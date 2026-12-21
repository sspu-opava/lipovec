import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = async (relativePath) => JSON.parse(await readFile(path.join(root, relativePath), 'utf8'));
const [baseline, metadata, registry, plan, placement, terrain] = await Promise.all([
  json('data/world/master/baseline.json'),
  json('data/world/master/metadata.json'),
  json('data/world/master/buildings.json'),
  json('data/world/master/plan-common.geojson'),
  json('assets-src/buildings/vrbovec/V-B14/placement.json'),
  json('runtime-assets/terrain/v-b14-reference-grid.json'),
]);

assert.equal(baseline.buildings, 87, 'baseline building count');
assert.equal(baseline.districts, 6, 'baseline district count');
assert.equal(baseline.dwellings, 326, 'baseline dwelling count');
assert.equal(registry.buildings.length, baseline.buildings, 'registry count');
assert.equal(metadata.vertical_datum, 'Bpv', 'vertical datum');
assert.equal(registry.vertical_datum, 'Bpv', 'building registry vertical datum');
assert.equal(registry.three_y_offset_m, 300, 'Three.js vertical offset');
assert.equal(registry.projection, metadata.crs_proj4, 'shared coordinate reference');
assert.equal(metadata.origin_lon_lat[0], 18.0221011, 'AEQD origin longitude');
assert.equal(metadata.origin_lon_lat[1], 49.8927372, 'AEQD origin latitude');

const ids = registry.buildings.map((building) => building.id);
assert.equal(new Set(ids).size, 87, 'unique building IDs');
assert.equal(new Set(registry.buildings.map((building) => building.district)).size, 6, 'districts represented');
assert.equal(registry.buildings.reduce((sum, building) => sum + building.dwellings, 0), 326, 'dwelling sum');

const buildingFeatures = plan.features.filter((feature) => feature.properties.kind === 'building');
assert.equal(buildingFeatures.length, 87, 'GeoJSON building count');
assert.deepEqual(new Set(buildingFeatures.map((feature) => feature.id)), new Set(ids), 'GeoJSON building IDs');
assert.equal(placement.id, 'V-B14', 'pilot ID');
assert.equal(baseline.pilot, placement.id, 'baseline pilot ID');

const pilot = registry.buildings.find((building) => building.id === placement.id);
const pilotFeature = buildingFeatures.find((feature) => feature.id === placement.id);
assert.ok(pilot && pilotFeature, 'V-B14 is present in the registry and GeoJSON');
for (const key of [
  'east_m', 'north_m', 'lon', 'lat', 'H_base_m', 'width_m', 'depth_m',
  'angle_deg_ccw_from_east', 'height_to_roof_m', 'H_roof_m', 'dwellings', 'footprint_m2',
]) {
  assert.ok(Math.abs(Number(pilot[key]) - Number(placement[key])) < 1e-8, `V-B14 ${key} matches placement`);
  assert.ok(Math.abs(Number(pilotFeature.properties[key]) - Number(placement[key])) < 1e-8, `V-B14 GeoJSON ${key} matches placement`);
}
assert.deepEqual(pilot.footprint_EN_m, placement.footprint_local_EN_m, 'V-B14 footprint coordinates');

assert.equal(terrain.vertical_datum, 'Bpv', 'terrain vertical datum');
assert.equal(terrain.pixel_size_m, 2, 'terrain sample spacing');
assert.equal(terrain.elevation_m.length, terrain.cols * terrain.rows, 'terrain sample dimensions');
assert.ok(terrain.elevation_m.every((height) => Number.isFinite(height) && height > 220 && height < 450), 'terrain values are finite and plausible');
assert.ok(placement.east_m > terrain.east_at_col0_m && placement.east_m < terrain.east_at_col0_m + (terrain.cols - 1) * terrain.pixel_size_m, 'terrain covers pilot east coordinate');
assert.ok(placement.north_m > terrain.north_at_row0_m - (terrain.rows - 1) * terrain.pixel_size_m && placement.north_m < terrain.north_at_row0_m, 'terrain covers pilot north coordinate');
assert.match(terrain.source, /legacy\/kronika-2050\/generated\/scene-data\.json#height/);

console.log('Baseline OK: 87 unique buildings, 6 districts, 326 dwellings, V-B14 placement and 2 m reference terrain verified.');
