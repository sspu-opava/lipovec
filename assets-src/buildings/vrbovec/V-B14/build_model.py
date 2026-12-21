"""Generate the editable V-B14 study and its four standalone GLB exports in Blender."""

import json
import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector


SOURCE = Path(__file__).resolve().parent
ROOT = SOURCE.parents[3]
OUTPUT = ROOT / "runtime-assets" / "buildings" / "vrbovec" / "V-B14"
PLACEMENT = json.loads((SOURCE / "placement.json").read_text(encoding="utf-8"))
W, D, H = (PLACEMENT[key] for key in ("width_m", "depth_m", "height_to_roof_m"))
END, EAVE_Z, EAVE_Y = W / 2, D / 2, 3.65
WALL_Z, WALL_END = EAVE_Z - 0.21, END - 0.13
RIDGE = H - 0.065
BALCONY_CUT = 5.9


def linear(rgb):
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb)


def material(name, color, roughness, metallic=0, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgb = linear(tuple(int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)))
    mat.diffuse_color = (*rgb, 1)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if glow:
        shader.inputs["Emission Color"].default_value = (*rgb, 1)
        shader.inputs["Emission Strength"].default_value = glow
    return mat


def timber_texture(mat):
    """Original tile, with board seams, long grain and scattered knots."""
    rng = np.random.default_rng(140)
    size = 512
    yy, xx = np.mgrid[0:size, 0:size]
    board = xx // 32
    grain_x = xx + 1.4 * np.sin(yy * (2 * np.pi / size) + board * 3.4)
    tone = rng.uniform(-0.09, 0.09, 16)[board]
    tone += 0.024 * np.sin(grain_x * 2.5) + 0.019 * np.sin(grain_x * 0.43 + yy * 0.025)
    tone += rng.normal(0.0, 0.012, (size, size))
    for i in range(16):
        cx = i * 32 + rng.integers(8, 24)
        cy = rng.integers(size)
        dx = xx - cx
        dy = (yy - cy + size // 2) % size - size // 2
        radius = np.sqrt((dx / 5.0) ** 2 + (dy / 16.0) ** 2)
        tone -= 0.17 * np.exp(-radius ** 2) + 0.014 * np.cos(radius * 8) * np.exp(-radius / 2)
    tone -= (xx % 32 == 0) * 0.19
    tone += (xx % 32 == 1) * 0.05
    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgb = np.clip(np.array([0.69, 0.49, 0.33]) + tone[:, :, None], 0, 1)
    rgba[:, :, :3] = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    # Float, scene-linear input. Packing as PNG applies the image's sRGB output transform.
    image = bpy.data.images.new("V-B14 · modřínové palubky", size, size, alpha=False, float_buffer=True)
    image.pixels.foreach_set(rgba.ravel())
    image.file_format = "PNG"
    image.pack()
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    mat.node_tree.links.new(node.outputs["Color"], mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])


def materials():
    result = {
        "timber": material("wood-larch-natural-01", "ae7f55", 0.83),
        "flat timber": material("wood-larch-distant-01", "ae7f55", 0.83),
        "slats": material("wood-larch-oiled-01", "996d4a", 0.72),
        "roof": material("metal-anthracite-standing-seam-01", "303e44", 0.58, 0.24),
        "frame": material("metal-anthracite-frame-01", "262b2b", 0.47, 0.18),
        "recess": material("wall-recess-01", "684c39", 0.93),
        "glass": material("glass-window-reflected-sky-01", "475e60", 0.32, 0.17, 0.23),
        "glass dark": material("glass-window-shade-01", "35464a", 0.38, 0.14, 0.16),
        "glass warm": material("glass-window-warm-01", "aa774a", 0.36, 0.09, 0.22),
        "base": material("stone-grey-01", "57504a", 0.94),
        "plaster": material("plaster-mineral-warm-01", "b9ac92", 0.93),
        "deck": material("wood-terrace-01", "796453", 0.86),
    }
    timber_texture(result["timber"])
    return result


class MeshParts:
    """Collect outward faces by material. Design coordinates use glTF axes."""

    def __init__(self):
        self.faces = {}

    def face(self, mat, points, outward):
        a, b, c = map(Vector, points[:3])
        normal = (b - a).cross(c - a)
        if normal.dot(Vector(outward)) < 0:
            points = points[::-1]
        self.faces.setdefault(mat, []).append((points, outward))

    def panel(self, mat, x0, x1, y0, y1, z, side):
        self.face(mat, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, side))

    def box(self, mat, x0, x1, y0, y1, z0, z1):
        for side, z in [(-1, z0), (1, z1)]:
            self.panel(mat, x0, x1, y0, y1, z, side)
        for side, x in [(-1, x0), (1, x1)]:
            self.face(mat, [(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)], (side, 0, 0))
        for side, y in [(-1, y0), (1, y1)]:
            self.face(mat, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], (0, side, 0))

    def create_object(self, name, collection, mats):
        vertices, polygons, material_indices, uvs = [], [], [], []
        for material_index, (mat, faces) in enumerate(self.faces.items()):
            for points, outward in faces:
                indices = range(len(vertices), len(vertices) + len(points))
                polygons.append(tuple(indices))
                vertices.extend((x, -z, y) for x, y, z in points)
                uvs.extend(((z if abs(outward[0]) > 0 else x) / 2.0, y / 3.7) for x, y, z in points)
                material_indices.append(material_index)
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(vertices, [], polygons)
        mesh.update()
        for mat in self.faces:
            mesh.materials.append(mats[mat])
        for polygon, index in zip(mesh.polygons, material_indices):
            polygon.material_index = index
        uv_layer = mesh.uv_layers.new(name="Palubky · UV")
        for loop, uv in zip(uv_layer.data, uvs):
            loop.uv = uv
        obj = bpy.data.objects.new(name, mesh)
        collection.objects.link(obj)
        return obj


def roof_y(z):
    return RIDGE - (RIDGE - EAVE_Y) * abs(z) / EAVE_Z


def build(level, collection, mats):
    envelope, roof, south, north = (MeshParts() for _ in range(4))
    wood = "flat timber" if level == 3 else "timber"
    unit_width = W / PLACEMENT["dwellings"]
    units = [
        (max(-WALL_END, -END + i * unit_width), min(WALL_END, -END + (i + 1) * unit_width))
        for i in range(PLACEMENT["dwellings"])
    ]
    cuts = [(center - 1.28, center + 1.49) for center in ((lo + hi) / 2 for lo, hi in units)]
    envelope.box("base", -WALL_END, WALL_END, 0, 0.19, -WALL_Z, WALL_Z)
    for side in (-1, 1):
        x = side * WALL_END
        envelope.face(wood, [(x, 0.19, -WALL_Z), (x, 0.19, WALL_Z),
                             (x, roof_y(WALL_Z), WALL_Z), (x, RIDGE, 0),
                             (x, roof_y(WALL_Z), -WALL_Z)], (side, 0, 0))

        edge = side * EAVE_Z
        if side > 0:
            roof_surface(roof, -END, END, 0, BALCONY_CUT)
            for lo, hi in zip([-END, *(end for _, end in cuts)], [*(start for start, _ in cuts), END]):
                roof_surface(roof, lo, hi, BALCONY_CUT, edge)
                roof.panel("frame", lo, hi, EAVE_Y - 0.11, EAVE_Y, edge, side)
        else:
            roof_surface(roof, -END, END, 0, edge)
            roof.panel("frame", -END, END, EAVE_Y - 0.11, EAVE_Y, edge, side)
        for end in (-END, END):
            roof.face("frame", [(end, RIDGE, 0), (end, RIDGE - 0.14, 0),
                                (end, EAVE_Y - 0.14, edge), (end, EAVE_Y, edge)],
                      (math.copysign(1, end), 0, 0))
        if level <= 1:
            # Two inclined strips per standing seam. The upper edge catches daylight.
            count = 54 if level == 0 else 34
            for i in range(count):
                x = -END + (i + 0.5) * W / count
                edge = side * (EAVE_Z - 0.08)
                if side > 0 and any(lo - 0.022 <= x <= hi + 0.022 for lo, hi in cuts):
                    edge = BALCONY_CUT
                peak = [(x, roof_y(z) + 0.028, z) for z in (0.15 * side, edge)]
                for direction in (-1, 1):
                    foot = [(x + direction * 0.021, roof_y(z) + 0.002, z) for z in (0.15 * side, edge)]
                    roof.face("roof", [foot[0], peak[0], peak[1], foot[1]], (0, 1, 0))
    roof.box("roof", -END, END, RIDGE - 0.03, H, -0.105, 0.105)

    for unit, (x0, x1) in enumerate(units):
        center = (x0 + x1) / 2
        patio(south, level, wood, x0, x1, center, unit)
        dormer(south, level, center, unit)
        entrance(north, level, wood, x0, x1, center)

    return [
        parts.create_object(name, collection, mats)
        for parts, name in [(envelope, "Sokl a štíty"), (roof, "Sedlová střecha"),
                            (south, "Jih · čtyři terasy a vikýře"), (north, "Sever · čtyři vstupy")]
    ]


def roof_surface(parts, lo, hi, start, end):
    parts.face("roof", [(lo, roof_y(start), start), (hi, roof_y(start), start),
                        (hi, roof_y(end), end), (lo, roof_y(end), end)], (0, 1, 0))


def glazed_opening(parts, level, lo, hi, bottom, top, z, side, warm=False):
    width = 0.075 if level == 0 else 0.095
    for a, b in [(lo, lo + width), (hi - width, hi)]:
        parts.panel("frame", a, b, bottom, top, z + side * 0.02, side)
    for a, b in [(bottom, bottom + width), (top - width, top)]:
        parts.panel("frame", lo + width, hi - width, a, b, z + side * 0.02, side)
    panel_count = 1 if level >= 2 else (3 if hi - lo > 2.5 else 2)
    step = (hi - lo - 2 * width) / panel_count
    for i in range(panel_count):
        a = lo + width + step * i
        finish = "glass warm" if warm and i == (1 if panel_count > 1 else 0) else ("glass" if i % 2 == 0 else "glass dark")
        parts.panel(finish, a, a + step, bottom + width, top - width, z, side)
        if i and level <= 1:
            parts.panel("frame", a - 0.027, a + 0.027, bottom + width, top - width, z + side * 0.035, side)


def patio(parts, level, wood, x0, x1, center, unit):
    lo, hi = center - 1.72, center + 1.39
    z, sill, head = WALL_Z, 0.23, 2.48
    parts.panel(wood, x0, lo, 0.19, head, z, 1)
    parts.panel(wood, hi, x1, 0.19, head, z, 1)
    parts.panel(wood, x0, x1, head, roof_y(WALL_Z) - 0.022, z, 1)
    inset = z - 0.62
    for jamb, direction in [(lo, 1), (hi, -1)]:
        parts.face("recess", [(jamb, sill, z), (jamb, head, z),
                              (jamb, head, inset), (jamb, sill, inset)], (direction, 0, 0))
    parts.face("recess", [(lo, head, z), (hi, head, z), (hi, head, inset), (lo, head, inset)], (0, -1, 0))
    if level == 3:
        parts.panel("glass", lo, hi, sill, head, inset, 1)
    else:
        glazed_opening(parts, level, lo, hi, sill, head, inset, 1, warm=unit in (0, 2))
    parts.box("deck", lo - 0.17, hi + 0.19, 0.12, sill, inset - 0.04, EAVE_Z - 0.025)
    if level == 0:
        for i in range(1, 9):
            a = lo - 0.17 + i * (hi - lo + 0.36) / 9
            parts.face("base", [(a, sill + 0.001, inset), (a + 0.012, sill + 0.001, inset),
                                (a + 0.012, sill + 0.001, EAVE_Z - 0.03), (a, sill + 0.001, EAVE_Z - 0.03)], (0, 1, 0))
        if unit < 3:
            parts.box("frame", x1 - 0.055, x1 + 0.005, 0.19, 3.66, z + 0.02, z + 0.09)


def dormer(parts, level, center, unit):
    lo, hi = center - 1.28, center + 1.49
    front, back, top = 7.16, 3.75, 5.70
    parts.face("roof", [(lo - 0.065, top, front + 0.08), (hi + 0.065, top, front + 0.08),
                        (hi + 0.065, top + 0.16, back), (lo - 0.065, top + 0.16, back)], (0, 1, 0))
    for x, sign in [(lo, -1), (hi, 1)]:
        parts.face("roof", [(x, 3.63, front), (x, top, front), (x, top + 0.16, back),
                            (x, roof_y(back), back), (x, roof_y(BALCONY_CUT), BALCONY_CUT)],
                   (sign, 0, 0))
    parts.panel("roof", lo, hi, roof_y(back), top + 0.16, back, -1)
    low, high = 4.10, 5.44
    parts.panel("frame", lo, hi, 3.63, low, front, 1)
    parts.panel("frame", lo, hi, high, top, front, 1)
    parts.panel("frame", lo, lo + 0.18, low, high, front, 1)
    parts.panel("frame", hi - 0.18, hi, low, high, front, 1)
    if level == 3:
        parts.panel("glass", lo + 0.18, hi - 0.18, low, high, front - 0.025, 1)
    else:
        glazed_opening(parts, level, lo + 0.18, hi - 0.18, low, high, front - 0.055, 1, warm=unit == 2)
    rail_z = 7.87
    parts.box("deck", lo, hi, 3.59, 3.70, front - 0.03, rail_z + 0.04)
    if level >= 2:
        parts.panel("slats", lo, hi, 3.68, 4.33, rail_z, 1)
    else:
        parts.box("slats", lo, hi, 4.27, 4.34, rail_z - 0.045, rail_z + 0.045)
        count = 21 if level == 0 else 14
        for i in range(count):
            x = lo + i * (hi - lo - 0.065) / (count - 1)
            parts.box("slats", x, x + 0.065, 3.53, 4.27, rail_z - 0.04, rail_z + 0.04)


def entrance(parts, level, wood, x0, x1, center):
    z, inset = -WALL_Z, -WALL_Z + 0.44
    lo, hi = center - 1.06, center + 0.26
    head = 2.51
    parts.panel("plaster", x0, lo, 0.19, head, z, -1)
    parts.panel("plaster", hi, x1, 0.19, head, z, -1)
    parts.panel(wood, x0, x1, head, roof_y(WALL_Z) - 0.022, z, -1)
    for jamb, direction in [(lo, 1), (hi, -1)]:
        parts.face("recess", [(jamb, 0.19, z), (jamb, head, z),
                              (jamb, head, inset), (jamb, 0.19, inset)], (direction, 0, 0))
    parts.face("recess", [(lo, head, z), (hi, head, z), (hi, head, inset), (lo, head, inset)], (0, -1, 0))
    parts.panel("frame", lo, hi, 0.19, head, inset, -1)
    parts.panel("slats", lo + 0.07, hi - 0.25, 0.24, head - 0.07, inset - 0.01, -1)
    parts.panel("glass", hi - 0.21, hi - 0.055, 0.24, head - 0.07, inset - 0.01, -1)
    parts.box("base", lo - 0.16, hi + 0.16, 0.02, 0.19, -EAVE_Z + 0.02, inset)
    if level <= 2:
        glazed_opening(parts, level, center + 0.72, min(x1 - 0.26, center + 2.09),
                       1.21, 2.27, z - 0.022, -1)
    if level <= 1:
        parts.box("roof", lo - 0.16, hi + 0.16, head, head + 0.07, -EAVE_Z + 0.02, inset)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.preferences.filepaths.save_version = 0
    OUTPUT.mkdir(parents=True, exist_ok=True)
    mats = materials()
    for level in range(4):
        collection = bpy.data.collections.new(f"LOD{level}")
        bpy.context.scene.collection.children.link(collection)
        objects = build(level, collection, mats)
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.ops.export_scene.gltf(
            filepath=str(OUTPUT / f"V-B14-lod{level}.glb"), export_format="GLB",
            use_selection=True, export_yup=True, export_image_format="JPEG"
        )
    for level in range(1, 4):
        collection = bpy.data.collections[f"LOD{level}"]
        collection.hide_viewport = True
        collection.hide_render = True
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "V-B14.blend"))


if __name__ == "__main__":
    main()
