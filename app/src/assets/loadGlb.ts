import { Box3, Group, Vector3 } from 'three';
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
    throw new Error(`Server vrátil HTTP ${response.status}.`);
  }

  const payload = await response.arrayBuffer();
  signal.throwIfAborted();
  // An SPA preview can return its HTML entry page with HTTP 200 for a missing asset.
  if (payload.byteLength < 12 || new DataView(payload).getUint32(0, true) !== 0x46546c67) {
    throw new Error('Server nevrátil platný soubor GLB.');
  }
  const base = typeof window === 'undefined' ? 'http://localhost/' : window.location.href;
  return parseGlb(payload, new URL('.', new URL(url, base)).href);
}

/** Validate bounds and the ground-center pivot in the local, unrotated GLB. */
export function validateGlbEnvelope(scene: Group, placement: BuildingPlacement): Vector3 {
  const bounds = new Box3().setFromObject(scene);
  const { width_m: width, depth_m: depth, height_to_roof_m: height } = placement;
  const limits = [
    [bounds.min.x, -width / 2], [bounds.max.x, width / 2],
    [bounds.min.y, 0], [bounds.max.y, height],
    [bounds.min.z, -depth / 2], [bounds.max.z, depth / 2],
  ] as const;
  if (limits.some(([actual, expected]) => !Number.isFinite(actual) || Math.abs(actual - expected) > 0.02)) {
    throw new Error('Rozměry nebo počátek GLB neodpovídají placement.json (tolerance 2 cm).');
  }
  return bounds.getSize(new Vector3());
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
