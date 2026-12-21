import assert from 'node:assert/strict';
import test from 'node:test';
import { terrainElevationAt } from '../src/terrain/terrainGrid.ts';
import { createTerrainGeometry } from '../src/terrain/createTerrainMesh.ts';

const grid = {
  id: 'test-grid',
  source: 'fixture',
  vertical_datum: 'Bpv',
  pixel_size_m: 2,
  cols: 3,
  rows: 3,
  east_at_col0_m: 10,
  north_at_row0_m: 20,
  elevation_m: [10, 12, 14, 20, 22, 24, 30, 32, 34],
  limitations: 'test fixture',
};

test('terrain sampling uses the shared east/north axes and bilinear interpolation', () => {
  assert.equal(terrainElevationAt(grid, 12, 18), 22);
  assert.equal(terrainElevationAt(grid, 11, 19), 16);
  assert.throws(() => terrainElevationAt(grid, 8, 18), RangeError);
});

test('terrain geometry uses metres, Bpv minus 300 m and upward-facing triangles', () => {
  const geometry = createTerrainGeometry(grid);
  const positions = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  assert.equal(positions.count, 9);
  assert.deepEqual([positions.getX(0), positions.getY(0), positions.getZ(0)], [10, -290, -20]);
  assert.deepEqual([positions.getX(8), positions.getY(8), positions.getZ(8)], [14, -266, -16]);
  assert.ok(normal.getY(0) > 0);
  assert.equal(geometry.index?.count, 24);
  geometry.dispose();
});
