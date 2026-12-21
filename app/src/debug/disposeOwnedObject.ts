import type { Object3D, Texture } from 'three';

/** Dispose unique resources owned by one object tree, without double-disposing aliases. */
export function disposeOwnedObject(root: Object3D): void {
  const geometries = new Set<{ dispose: () => void }>();
  const materials = new Set<{ dispose: () => void }>();
  const textures = new Set<Texture>();
  const bitmaps = new Set<ImageBitmap>();

  root.traverse((object) => {
    if (!('geometry' in object) || !('material' in object)) return;
    const mesh = object as Object3D & {
      geometry?: { dispose: () => void };
      material?: { dispose: () => void } | { dispose: () => void }[];
    };
    if (mesh.geometry) geometries.add(mesh.geometry);
    const list = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of list) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value && typeof value === 'object' && 'isTexture' in value && 'dispose' in value) {
          textures.add(value as Texture);
        }
      }
    }
  });

  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) {
    const image: unknown = texture.source.data;
    if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) bitmaps.add(image);
    texture.dispose();
  }
  for (const bitmap of bitmaps) bitmap.close();
}
