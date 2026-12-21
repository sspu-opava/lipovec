import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { resolveLodUrl } from '../src/assets/assetManifest.ts';
import { parseGlb, placeGlbScene } from '../src/assets/loadGlb.ts';
import { placementAngleToThreeY, placementToThreeTranslation } from '../src/geo/placement.ts';

const placement = JSON.parse(await readFile(new URL('../../assets-src/buildings/vrbovec/V-B14/placement.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(await readFile(new URL('../../assets-src/buildings/vrbovec/V-B14/asset.json', import.meta.url), 'utf8'));
const bytes = await readFile(new URL('./assets/asymmetric-reference.glb', import.meta.url));
const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

test('unavailable LODs resolve to placeholders without requests', () => {
  for (const level of [0, 1, 2, 3]) assert.equal(resolveLodUrl(manifest, level), null);
});

test('a configured LOD resolves to its per-building runtime URL', () => {
  const withLod = { ...manifest, lods: { ...manifest.lods, '2': 'V-B14-lod2.glb' } };
  assert.equal(resolveLodUrl(withLod, 2), '/world/assets/vrbovec/V-B14/V-B14-lod2.glb');
});

test('the asymmetric test GLB parses and matches the V-B14 envelope', async () => {
  const gltf = await parseGlb(buffer);
  const bounds = new Box3().setFromObject(gltf.scene).getSize(new Vector3());
  assert.ok(Math.abs(bounds.x - placement.width_m) < 1e-5);
  assert.ok(Math.abs(bounds.y - placement.height_to_roof_m) < 1e-5);
  assert.ok(Math.abs(bounds.z - placement.depth_m) < 1e-5);
  assert.ok(gltf.scene.getObjectByName('South_facade_marker'));
  assert.ok(gltf.scene.getObjectByName('East_facade_marker'));
});

test('GLB pivot and south/east markers preserve the shared placement and orientation', async () => {
  const gltf = await parseGlb(buffer);
  const root = placeGlbScene(gltf.scene, placement);
  root.updateMatrixWorld(true);
  assert.deepEqual(root.position.toArray(), Object.values(placementToThreeTranslation(placement)));
  assert.equal(root.rotation.y, placementAngleToThreeY(placement));

  const southMarker = root.getObjectByName('South_facade_marker');
  const eastMarker = root.getObjectByName('East_facade_marker');
  assert.ok(southMarker && eastMarker);
  const south = southMarker.getWorldPosition(new Vector3());
  const east = eastMarker.getWorldPosition(new Vector3());
  assert.ok(south.z > root.position.z, 'positive local Z is south in Three.js');
  assert.ok(east.x > root.position.x, 'positive local X is east in Three.js');
  assert.ok(Math.abs(south.y - (root.position.y + 1.7)) < 1e-5);
});
