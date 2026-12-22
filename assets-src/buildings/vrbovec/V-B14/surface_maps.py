"""Original procedural PBR textures for the V-B14 exteriors."""

from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np


def image_from_rgb(name, rgb, color):
    height, width = rgb.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=False, float_buffer=color)
    if color:
        # Float Blender images store color in scene-linear space.
        rgb = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    else:
        image.colorspace_settings.name = "Non-Color"
    pixels = np.ones((height, width, 4), dtype=np.float32)
    pixels[:, :, :3] = rgb
    image.pixels.foreach_set(pixels.ravel())
    return image


def packed_color(name, rgb):
    source = image_from_rgb(name, np.clip(rgb, 0, 1), color=True)
    source.file_format = "JPEG"
    with TemporaryDirectory() as directory:
        file = Path(directory) / f"{name}.jpg"
        source.save(filepath=str(file), quality=89)
        image = bpy.data.images.load(str(file))
        image.pack()
        image.filepath = f"//{file.name}"
    bpy.data.images.remove(source)
    image.name = name
    return image


def packed_data(name, rgb):
    image = image_from_rgb(name, np.clip(rgb, 0, 1), color=False)
    # Lossless storage for tangent-space vectors and PBR data channels.
    image.file_format = "PNG"
    image.pack()
    return image


def texture_node(mat, image):
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    node.label = image.name
    return node


def apply_maps(mat, name, rgb, relief=None, rough=None):
    tree = mat.node_tree
    shader = tree.nodes.get("Principled BSDF")
    color = texture_node(mat, packed_color(f"{name}-basecolor", rgb))
    tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
    if relief is not None:
        dx = (np.roll(relief, -1, axis=1) - np.roll(relief, 1, axis=1)) / 2
        dy = (np.roll(relief, -1, axis=0) - np.roll(relief, 1, axis=0)) / 2
        normal = np.stack((-dx, -dy, np.ones_like(dx)), axis=2)
        normal /= np.linalg.norm(normal, axis=2, keepdims=True)
        node = texture_node(mat, packed_data(f"{name}-normal", normal * 0.5 + 0.5))
        normal_map = tree.nodes.new("ShaderNodeNormalMap")
        tree.links.new(node.outputs["Color"], normal_map.inputs["Color"])
        tree.links.new(normal_map.outputs["Normal"], shader.inputs["Normal"])
    if rough is not None:
        # glTF uses green for roughness and blue for metallic.
        packed = np.stack((np.ones_like(rough), rough, np.zeros_like(rough)), axis=2)
        node = texture_node(mat, packed_data(f"{name}-metal-rough", packed))
        channels = tree.nodes.new("ShaderNodeSeparateColor")
        tree.links.new(node.outputs["Color"], channels.inputs["Color"])
        tree.links.new(channels.outputs["Green"], shader.inputs["Roughness"])
        tree.links.new(channels.outputs["Blue"], shader.inputs["Metallic"])


def larch():
    """A two-metre tile of sixteen boards with separate color and relief."""
    rng = np.random.default_rng(140)
    size = 512
    y, x = np.mgrid[0:size, 0:size]
    board = x // 32
    u = x + 1.5 * np.sin(y * (2 * np.pi / size) + board * 3.4)
    grain = 0.018 * np.sin(u * 2.5) + 0.019 * np.sin(u * 0.43 + y * (4 * np.pi / size))
    grain += 0.012 * np.cos(u * 1.08 + np.sin(y * (6 * np.pi / size)))
    seam = np.take(np.array([1.0, 0.43, 0.11] + [0.0] * 28 + [0.32]), x % 32)
    tone = rng.uniform(-0.063, 0.061, 16)[board] + grain - seam * 0.22
    tone += rng.normal(0.0, 0.009, (size, size))
    relief = grain * 2.6 - seam * 0.48
    for i in range(16):
        cx = i * 32 + rng.integers(8, 24)
        for cy in rng.integers(size, size=2):
            dx = x - cx
            dy = (y - cy + size // 2) % size - size // 2
            radius = np.sqrt((dx / 4.0) ** 2 + (dy / 12.0) ** 2)
            knot = np.exp(-radius ** 2)
            tone -= 0.12 * knot + 0.012 * np.cos(radius * 8) * np.exp(-radius / 2)
            relief -= 0.13 * knot
    rgb = np.array([0.69, 0.51, 0.36]) + tone[:, :, None]
    rough = np.clip(np.round((0.79 + grain * 0.55 + seam * 0.07) * 63) / 63, 0, 1)
    return rgb, relief, rough


def mineral(seed, base):
    rng = np.random.default_rng(seed)
    grit = rng.normal(0, 0.015, (128, 128))
    variation = rng.normal(0, 0.017, (16, 16)).repeat(8, axis=0).repeat(8, axis=1)
    field = (variation + np.roll(variation, 4, axis=1) + np.roll(variation, 4, axis=0)) / 3
    color = np.asarray(base) + (grit + field)[:, :, None]
    return color, grit * 4


def reduced(array, factor):
    height, width = array.shape[:2]
    tail = array.shape[2:]
    return array.reshape(height // factor, factor, width // factor, factor, *tail).mean(axis=(1, 3))
