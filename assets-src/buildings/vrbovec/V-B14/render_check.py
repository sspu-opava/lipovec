from pathlib import Path
import sys
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[4] / "runtime-assets" / "buildings" / "vrbovec" / "V-B14"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root / 'V-B14-lod0.glb'))
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 20
scene.cycles.use_denoising = True
scene.render.resolution_x = 1240
scene.render.resolution_y = 740
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.world = bpy.data.worlds.new('Overcast')
scene.world.use_nodes = True
background = scene.world.node_tree.nodes.get('Background')
background.inputs[0].default_value = (.75, .83, 1, 1)
background.inputs[1].default_value = .45

bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.018))
floor = bpy.context.object
mat = bpy.data.materials.new('Studio floor')
mat.diffuse_color = (.38, .36, .30, 1)
floor.data.materials.append(mat)

sun = bpy.data.lights.new('Sun', 'SUN')
sun.energy = 2.2
sun.angle = .12
light = bpy.data.objects.new('Sun', sun)
scene.collection.objects.link(light)
light.rotation_euler = Vector((19, 24, -27)).to_track_quat('-Z', 'Y').to_euler()

bpy.ops.object.camera_add()
camera = bpy.context.object
scene.camera = camera
camera.data.lens = 45
views = [
    ("jih", (-22, -39, 10.4), (0, 0, 3.5), 45),
    ("sever", (22, 38, 13), (0, 0, 3.5), 45),
    ("stit", (-30, -0.5, 6.7), (0, 0, 3.8), 45),
    ("nadhled", (-23, 31, 33), (0, 0, 3.0), 39),
    ("detail", (-9.8, -14.4, 4.1), (-7.35, -7.2, 2.85), 44),
]
selected = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if selected and set(selected) - {view[0] for view in views}:
    raise ValueError(f"Unknown view: {selected}")
for view, coords, target, lens in views:
    if selected and view not in selected:
        continue
    camera.location = coords
    camera.data.lens = lens
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = str(root / f'V-B14-kontrola-{view}.png')
    bpy.ops.render.render(write_still=True)
