import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { resolveLodUrl } from '../src/assets/assetManifest.ts';
import { loadGlb, parseGlb, placeGlbScene, validateGlbEnvelope } from '../src/assets/loadGlb.ts';
import { placementAngleToThreeY, placementToThreeTranslation } from '../src/geo/placement.ts';

const placement = JSON.parse(await readFile(new URL('../../assets-src/buildings/vrbovec/V-B14/placement.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(await readFile(new URL('../../assets-src/buildings/vrbovec/V-B14/asset.json', import.meta.url), 'utf8'));
const bytes = await readFile(new URL('./assets/asymmetric-reference.glb', import.meta.url));
const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

test('unavailable LODs resolve to placeholders without requests', () => {
  const planned = { ...manifest, lods: { 0: null, 1: null, 2: null, 3: null } };
  for (const level of [0, 1, 2, 3]) assert.equal(resolveLodUrl(planned, level), null);
});

test('all four exterior LODs resolve to their own runtime URLs', () => {
  for (const level of [0, 1, 2, 3]) {
    assert.equal(resolveLodUrl(manifest, level), `/world/assets/vrbovec/V-B14/V-B14-lod${level}.glb`);
  }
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

test('a same-size GLB with an offset pivot is rejected', async () => {
  const { scene } = await parseGlb(buffer);
  validateGlbEnvelope(scene, placement);
  scene.position.x = 0.1;
  assert.throws(() => validateGlbEnvelope(scene, placement), /počátek GLB/);
});

test('model fetch reports an HTML fallback and respects cancellation', async () => {
  const url = 'data:text/html,<!doctype html><title>Asset Lab</title>';
  await assert.rejects(loadGlb(url, new AbortController().signal), /platný soubor GLB/);
  await assert.rejects(loadGlb(url, AbortSignal.abort()), { name: 'AbortError' });
});

test('the exported exterior has consistent placement, PBR maps and strictly cheaper LODs', async (context) => {
  // Node has no image decoder. Check the embedded image signatures and let Three.js parse
  // the actual GLB structure, geometry, scene transforms and texture bindings.
  globalThis.self = globalThis;
  const imageTypes = { 'image/jpeg': 0, 'image/png': 0 };
  globalThis.createImageBitmap = async (blob) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (blob.type === 'image/jpeg') {
      assert.deepEqual([...bytes.slice(0, 3)], [0xff, 0xd8, 0xff]);
    } else {
      assert.equal(blob.type, 'image/png');
      assert.deepEqual([...bytes.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    }
    imageTypes[blob.type]++;
    return { width: 512, height: 512 };
  };
  context.after(() => {
    delete globalThis.self;
    delete globalThis.createImageBitmap;
  });
  let previousTriangles = Infinity;
  let previousBytes = Infinity;
  for (const level of [0, 1, 2, 3]) {
    const url = new URL(`../../runtime-assets/buildings/vrbovec/V-B14/${manifest.lods[level]}`, import.meta.url);
    const file = await readFile(url);
    const { scene } = await parseGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
    validateGlbEnvelope(scene, placement);
    const root = placeGlbScene(scene, placement);
    assert.deepEqual(root.position.toArray(), Object.values(placementToThreeTranslation(placement)));
    assert.equal(root.rotation.y, placementAngleToThreeY(placement));
    let triangles = 0;
    let meshes = 0;
    const materials = new Map();
    scene.traverse((object) => {
      if (!object.isMesh) return;
      triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
      meshes++;
      materials.set(object.material.name, object.material);
    });
    assert.ok(triangles > 0 && triangles < previousTriangles);
    assert.ok(file.byteLength < previousBytes);
    if (level === 3) assert.ok(triangles <= 500);
    if (level === 0) {
      const timber = materials.get('wood-larch-natural-01');
      assert.ok(timber?.map && timber.normalMap && timber.roughnessMap && timber.metalnessMap);
      assert.equal(timber.map.colorSpace, 'srgb');
      assert.equal(timber.normalMap.colorSpace, '');
      assert.equal(timber.roughnessMap.colorSpace, '');
      assert.ok(materials.get('plaster-mineral-warm-01-detail')?.normalMap);
      assert.ok(materials.get('stone-grey-01-detail')?.normalMap);
    }
    context.diagnostic(`LOD ${level}: ${triangles} triangles, ${meshes} mesh primitives, ${file.byteLength} bytes`);
    previousTriangles = triangles;
    previousBytes = file.byteLength;
  }
  assert.deepEqual(imageTypes, { 'image/jpeg': 5, 'image/png': 5 });
});
