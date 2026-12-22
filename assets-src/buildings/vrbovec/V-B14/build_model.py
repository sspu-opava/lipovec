"""Generate the editable V-B14 exterior and its four standalone GLB exports."""

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


SOURCE = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE))
from surface_maps import apply_maps, larch, mineral, reduced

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


def materials():
    result = {
        "timber fine": material("wood-larch-natural-01", "b0825c", 0.79),
        "timber": material("wood-larch-natural-01-lod1", "b0825c", 0.79),
        "timber low": material("wood-larch-natural-01-lod2", "b0825c", 0.79),
        "flat timber": material("wood-larch-distant-01", "b0825c", 0.79),
        "slats": material("wood-larch-oiled-01", "996d4a", 0.72),
        "roof": material("metal-anthracite-standing-seam-01", "303e44", 0.58, 0.24),
        "frame": material("metal-anthracite-frame-01", "262b2b", 0.47, 0.18),
        "flashing": material("metal-zinc-anthracite-edge-01", "3e4849", 0.43, 0.47),
        "recess": material("wall-recess-01", "684c39", 0.93),
        "glass": material("glass-window-reflected-sky-01", "445654", 0.17, 0.18, 0.14),
        "glass dark": material("glass-window-shade-01", "354247", 0.23, 0.16, 0.11),
        "glass warm": material("glass-window-warm-01", "916847", 0.25, 0.11, 0.16),
        "base": material("stone-grey-01", "57504a", 0.94),
        "base fine": material("stone-grey-01-detail", "57504a", 0.94),
        "plaster": material("plaster-mineral-warm-01", "b9ac92", 0.93),
        "plaster fine": material("plaster-mineral-warm-01-detail", "b9ac92", 0.93),
        "deck": material("wood-terrace-01", "796453", 0.86),
    }
    rgb, relief, rough = larch()
    apply_maps(result["timber fine"], "larch-512", rgb, relief, rough)
    apply_maps(result["timber"], "larch-256", reduced(rgb, 2), reduced(relief, 2))
    apply_maps(result["timber low"], "larch-128", reduced(rgb, 4))
    for key, name, seed, color in [
        ("plaster fine", "mineral-plaster-128", 42, (0.73, 0.68, 0.58)),
        ("base fine", "stone-plinth-128", 64, (0.34, 0.31, 0.28)),
    ]:
        rgb, relief = mineral(seed, color)
        apply_maps(result[key], name, rgb, relief)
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

    def tube(self, mat, path, radius, sides=8):
        centers = list(map(Vector, path))
        rings = []
        for i, center in enumerate(centers):
            axis = (centers[min(i + 1, len(centers) - 1)] - centers[max(0, i - 1)]).normalized()
            seed = Vector((0, 0, 1)) if abs(axis.z) < 0.95 else Vector((0, 1, 0))
            right = axis.cross(seed).normalized()
            up = axis.cross(right)
            rings.append([
                center + radius * (math.cos(a) * right + math.sin(a) * up)
                for a in (2 * math.pi * j / sides for j in range(sides))
            ])
        for i, (start, end) in enumerate(zip(rings, rings[1:])):
            for j in range(sides):
                k = (j + 1) % sides
                normal = (start[j] + start[k]) / 2 - centers[i]
                self.face(mat, [start[j], start[k], end[k], end[j]], normal)
        self.face(mat, rings[0], centers[0] - centers[1])
        self.face(mat, rings[-1], centers[-1] - centers[-2])

    def create_object(self, name, collection, mats):
        vertices, polygons, material_indices, uvs = [], [], [], []
        for material_index, (mat, faces) in enumerate(self.faces.items()):
            for points, outward in faces:
                indices = range(len(vertices), len(vertices) + len(points))
                polygons.append(tuple(indices))
                vertices.extend((x, -z, y) for x, y, z in points)
                u_scale, v_scale = (0.65, 0.55) if mat in ("plaster fine", "base fine") else (2.0, 3.7)
                if abs(outward[1]) > 0.5:
                    uvs.extend((x / u_scale, z / v_scale) for x, _, z in points)
                else:
                    uvs.extend(((z if abs(outward[0]) > 0.5 else x) / u_scale, y / v_scale) for x, y, z in points)
                material_indices.append(material_index)
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(vertices, [], polygons)
        mesh.update()
        for mat in self.faces:
            mesh.materials.append(mats[mat])
        for polygon, index in zip(mesh.polygons, material_indices):
            polygon.material_index = index
        uv_layer = mesh.uv_layers.new(name="Exteriér · UV")
        for loop, uv in zip(uv_layer.data, uvs):
            loop.uv = uv
        obj = bpy.data.objects.new(name, mesh)
        collection.objects.link(obj)
        return obj


def roof_y(z):
    return RIDGE - (RIDGE - EAVE_Y) * abs(z) / EAVE_Z


def build(level, collection, mats):
    envelope, roof, south, north = (MeshParts() for _ in range(4))
    wood = ("timber fine", "timber", "timber low", "flat timber")[level]
    unit_width = W / PLACEMENT["dwellings"]
    units = [
        (max(-WALL_END, -END + i * unit_width), min(WALL_END, -END + (i + 1) * unit_width))
        for i in range(PLACEMENT["dwellings"])
    ]
    cuts = [(center - 1.28, center + 1.49) for center in ((lo + hi) / 2 for lo, hi in units)]
    envelope.box("base fine" if level == 0 else "base", -WALL_END, WALL_END, 0, 0.19, -WALL_Z, WALL_Z)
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
                if level <= 1:
                    gutter(roof, lo, hi, side, level)
        else:
            roof_surface(roof, -END, END, 0, edge)
            roof.panel("frame", -END, END, EAVE_Y - 0.11, EAVE_Y, edge, side)
            if level <= 1:
                gutter(roof, -END, END, side, level)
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
        rooflight(roof, center + 0.62, level)
        if level <= 1:
            downpipe(south, min(x1 - 0.17, END - 0.29), 1, level)
            if unit in (0, 3):
                downpipe(north, x0 + 0.21 if unit == 0 else x1 - 0.21, -1, level)
        if level == 0:
            snow_rail(roof, x0 + 0.24, x1 - 0.24)

    return [
        parts.create_object(name, collection, mats)
        for parts, name in [(envelope, "Sokl a štíty"), (roof, "Sedlová střecha"),
                            (south, "Jih · čtyři terasy a vikýře"), (north, "Sever · čtyři vstupy")]
    ]


def roof_surface(parts, lo, hi, start, end):
    parts.face("roof", [(lo, roof_y(start), start), (hi, roof_y(start), start),
                        (hi, roof_y(end), end), (lo, roof_y(end), end)], (0, 1, 0))


def gutter(parts, lo, hi, side, level):
    profile = [(7.80, 3.62), (7.84, 3.53), (7.94, 3.51), (8.0, 3.60)]
    if level == 1:
        profile = [(7.80, 3.62), (7.89, 3.52), (8.0, 3.60)]
    for (a, ay), (b, by) in zip(profile, profile[1:]):
        parts.face("flashing", [(lo, ay, a * side), (hi, ay, a * side),
                                (hi, by, b * side), (lo, by, b * side)], (0, -1, 0))


def downpipe(parts, x, side, level):
    path = [(x, y, z * side) for y, z in
            [(3.54, 7.92), (3.42, 7.90), (3.30, 7.86), (0.33, 7.86), (0.21, 7.94)]]
    parts.tube("flashing", path, 0.036, 10 if level == 0 else 6)
    if level == 0:
        for y in (0.72, 1.9, 3.10):
            parts.tube("frame", [(x, y, 7.86 * side), (x, y + 0.035, 7.86 * side)], 0.044)


def snow_rail(parts, lo, hi):
    z = 3.4
    y = roof_y(z)
    parts.tube("flashing", [(lo, y + 0.15, z), (hi, y + 0.15, z)], 0.019, 6)
    for x in (lo + 0.12, (lo + hi) / 2, hi - 0.12):
        parts.box("frame", x - 0.031, x + 0.031, y - 0.045, y + 0.155, z - 0.031, z + 0.031)


def rooflight(parts, x, level):
    lo, hi = x - 0.55, x + 0.55
    edge, ridge = -4.25, -2.63

    def sash(material_name, a, b, near, far, lift):
        parts.face(material_name, [(a, roof_y(near) + lift, near), (b, roof_y(near) + lift, near),
                                   (b, roof_y(far) + lift, far), (a, roof_y(far) + lift, far)], (0, 1, 0))

    if level == 3:
        sash("glass dark", lo, hi, edge, ridge, 0.034)
        return
    rim = 0.085
    lift = 0.095
    sash("glass dark", lo + rim, hi - rim, edge + rim, ridge - rim, lift - 0.018)
    sash("flashing", lo, hi, edge, edge + rim, lift)
    sash("flashing", lo, hi, ridge - rim, ridge, lift)
    sash("frame", lo, lo + rim, edge + rim, ridge - rim, lift)
    sash("frame", hi - rim, hi, edge + rim, ridge - rim, lift)
    if level <= 1:
        for a, sign in [(lo, -1), (hi, 1)]:
            parts.face("frame", [(a, roof_y(edge), edge), (a, roof_y(edge) + lift, edge),
                                 (a, roof_y(ridge) + lift, ridge), (a, roof_y(ridge), ridge)], (sign, 0, 0))
        for z, sign in [(edge, -1), (ridge, 1)]:
            parts.panel("flashing", lo, hi, roof_y(z), roof_y(z) + lift, z, sign)


def pull_handle(parts, x, y, z, side):
    parts.tube("flashing", [
        (x, y - 0.13, z), (x, y - 0.13, z + 0.043 * side),
        (x, y + 0.13, z + 0.043 * side), (x, y + 0.13, z),
    ], 0.013, 8)


def glazed_opening(parts, level, lo, hi, bottom, top, z, side, warm=False):
    width = 0.075 if level == 0 else 0.095
    for a, b in [(lo, lo + width), (hi - width, hi)]:
        if level == 0:
            parts.box("frame", a, b, bottom, top, z - 0.016, z + 0.016)
        else:
            parts.panel("frame", a, b, bottom, top, z + side * 0.02, side)
    for a, b in [(bottom, bottom + width), (top - width, top)]:
        if level == 0:
            parts.box("frame", lo + width, hi - width, a, b, z - 0.016, z + 0.016)
        else:
            parts.panel("frame", lo + width, hi - width, a, b, z + side * 0.02, side)
    panel_count = 1 if level >= 2 else (3 if hi - lo > 2.5 else 2)
    step = (hi - lo - 2 * width) / panel_count
    for i in range(panel_count):
        a = lo + width + step * i
        finish = "glass warm" if warm and i == (1 if panel_count > 1 else 0) else ("glass" if i % 2 == 0 else "glass dark")
        parts.panel(finish, a, a + step, bottom + width, top - width, z, side)
        if i and level <= 1:
            parts.panel("frame", a - 0.027, a + 0.027, bottom + width, top - width, z + side * 0.035, side)
        if level == 0 and i == 1 and top - bottom > 1.6:
            pull_handle(parts, a + 0.045, bottom + 1.02, z + 0.025 * side, side)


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
        for i in range(1, 25):
            a = lo - 0.17 + i * (hi - lo + 0.36) / 25
            parts.face("recess", [(a, sill + 0.001, inset), (a + 0.009, sill + 0.001, inset),
                                  (a + 0.009, sill + 0.001, EAVE_Z - 0.03), (a, sill + 0.001, EAVE_Z - 0.03)],
                       (0, 1, 0))
        parts.box("flashing", lo, hi, sill + 0.007, sill + 0.046, inset + 0.015, inset + 0.10)
        parts.box("flashing", lo, hi, head - 0.03, head + 0.017, z - 0.04, z + 0.032)
        parts.box("frame", hi + 0.24, hi + 0.37, 1.93, 2.19, z, z + 0.065)
        parts.panel("glass warm", hi + 0.267, hi + 0.343, 1.96, 2.15, z + 0.066, 1)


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
    if level <= 1:
        parts.box("flashing", lo - 0.065, hi + 0.065, top - 0.065, top, front + 0.034, front + 0.088)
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
        if level == 0:
            parts.box("flashing", lo, hi, 3.61, 3.67, rail_z + 0.037, rail_z + 0.058)


def entrance(parts, level, wood, x0, x1, center):
    z, inset = -WALL_Z, -WALL_Z + 0.44
    lo, hi = center - 1.06, center + 0.26
    head = 2.51
    plaster = "plaster fine" if level == 0 else "plaster"
    parts.panel(plaster, x0, lo, 0.19, head, z, -1)
    window_left, window_right = center + 0.72, min(x1 - 0.26, center + 2.09)
    window_sill, window_top = 1.21, 2.27
    if level <= 1:
        parts.panel(plaster, hi, window_left, 0.19, head, z, -1)
        parts.panel(plaster, window_right, x1, 0.19, head, z, -1)
        parts.panel(plaster, window_left, window_right, 0.19, window_sill, z, -1)
        parts.panel(plaster, window_left, window_right, window_top, head, z, -1)
        window_inset = z + 0.20
        for x, sign in [(window_left, 1), (window_right, -1)]:
            parts.face("recess", [(x, window_sill, z), (x, window_sill, window_inset),
                                  (x, window_top, window_inset), (x, window_top, z)], (sign, 0, 0))
        parts.face("recess", [(window_left, window_top, z), (window_right, window_top, z),
                              (window_right, window_top, window_inset), (window_left, window_top, window_inset)],
                   (0, -1, 0))
        parts.box("flashing", window_left - 0.034, window_right + 0.034,
                  window_sill - 0.041, window_sill, z - 0.055, window_inset)
        glazed_opening(parts, level, window_left, window_right, window_sill, window_top, window_inset, -1)
    else:
        parts.panel(plaster, hi, x1, 0.19, head, z, -1)
    parts.panel(wood, x0, x1, head, roof_y(WALL_Z) - 0.022, z, -1)
    for jamb, direction in [(lo, 1), (hi, -1)]:
        parts.face("recess", [(jamb, 0.19, z), (jamb, head, z),
                              (jamb, head, inset), (jamb, 0.19, inset)], (direction, 0, 0))
    parts.face("recess", [(lo, head, z), (hi, head, z), (hi, head, inset), (lo, head, inset)], (0, -1, 0))
    parts.panel("frame", lo, hi, 0.19, head, inset, -1)
    parts.panel("slats", lo + 0.07, hi - 0.25, 0.24, head - 0.07, inset - 0.01, -1)
    parts.panel("glass", hi - 0.21, hi - 0.055, 0.24, head - 0.07, inset - 0.01, -1)
    parts.box("base", lo - 0.16, hi + 0.16, 0.02, 0.19, -EAVE_Z + 0.02, inset)
    if level == 2:
        glazed_opening(parts, level, window_left, window_right, window_sill, window_top, z - 0.022, -1)
    if level <= 1:
        parts.box("roof", lo - 0.16, hi + 0.16, head, head + 0.07, -EAVE_Z + 0.02, inset)
    if level == 0:
        pull_handle(parts, hi - 0.35, 1.28, inset - 0.017, -1)
        for x in (lo - 0.045, hi + 0.045):
            parts.tube("frame", [(x, head - 0.23, z + 0.04), (x, head + 0.015, -EAVE_Z + 0.034)], 0.022, 6)
        parts.box("frame", lo + 0.10, lo + 0.28, head - 0.065, head - 0.034, inset - 0.20, inset - 0.06)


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
            use_selection=True, export_yup=True, export_image_format="AUTO"
        )
    for level in range(1, 4):
        collection = bpy.data.collections[f"LOD{level}"]
        collection.hide_viewport = True
        collection.hide_render = True
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "V-B14.blend"))


if __name__ == "__main__":
    main()
