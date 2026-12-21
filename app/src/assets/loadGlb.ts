import { Group } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { BuildingPlacement } from '../geo/placement.ts';
import { placementAngleToThreeY, placementToThreeTranslation } from '../geo/placement.ts';

/** Initialize GLTFLoader only when a user requests an actual GLB. */
export async function parseGlb(payload: ArrayBuffer, resourcePath = ''): Promise<GLTF> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  return loader.parseAsync(payload, resourcePath);
}

/** Fetch and parse one model on demand. The signal cancels the network request. */
export async function loadGlb(url: string, signal: AbortSignal): Promise<GLTF> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Could not load GLB ${url}: ${response.status} ${response.statusText}`);
  }

  const payload = await response.arrayBuffer();
  const base = typeof window === 'undefined' ? 'http://localhost/' : window.location.href;
  return parseGlb(payload, new URL('.', new URL(url, base)).href);
}

/** Keep all LOD files on one placement pivot, in the shared project coordinates. */
export function placeGlbScene(scene: Group, placement: BuildingPlacement): Group {
  const root = new Group();
  root.name = placement.id;
  const translation = placementToThreeTranslation(placement);
  root.position.set(translation.x, translation.y, translation.z);
  root.rotation.y = placementAngleToThreeY(placement);
  root.add(scene);
  return root;
}
