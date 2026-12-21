import type { Group } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

/** Fetch a single GLB only when requested, then initialize the loader on demand. */
export async function loadGlb(url: string, signal: AbortSignal): Promise<GLTF> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Could not load GLB ${url}: ${response.status} ${response.statusText}`);
  }

  const payload = await response.arrayBuffer();
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  return loader.parseAsync(payload, new URL('.', new URL(url, window.location.href)).href);
}

export function gltfScene(gltf: GLTF): Group {
  return gltf.scene;
}
