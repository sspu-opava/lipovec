import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { footprintToThreeWorld, placementAngleToThreeY, placementToThreeTranslation } from '../src/geo/placement.ts';

const placement = JSON.parse(await readFile(new URL('../../assets-src/buildings/vrbovec/V-B14/placement.json', import.meta.url), 'utf8'));

test('V-B14 uses the shared east, Bpv minus 300 m, negative north transform', () => {
  assert.deepEqual(placementToThreeTranslation(placement), {
    x: -740.5440177022548,
    y: 65.06,
    z: -304.51772939801435,
  });
});

test('placement orientation is a Three.js rotation around positive Y', () => {
  assert.ok(Math.abs(placementAngleToThreeY(placement) - (-0.0074146505606728945 * Math.PI / 180)) < 1e-15);
});

test('the rotated footprint returns to the placement coordinates and preserves its dimensions', () => {
  const actual = footprintToThreeWorld(placement);
  const expected = placement.footprint_local_EN_m.map(([east, north]) => [east, 65.06, -north]);
  actual.forEach((point, index) => {
    point.forEach((value, axis) => assert.ok(Math.abs(value - expected[index][axis]) < 1e-9));
  });

  const corners = placement.footprint_local_EN_m.slice(0, -1);
  const edgeLength = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  assert.ok(Math.abs(edgeLength(corners[0], corners[1]) - placement.width_m) < 0.01);
  assert.ok(Math.abs(edgeLength(corners[1], corners[2]) - placement.depth_m) < 0.01);
  assert.ok(Math.abs(placement.H_roof_m - placement.H_base_m - placement.height_to_roof_m) < 1e-9);
});
