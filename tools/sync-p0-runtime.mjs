import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputRoot = path.join(root, 'app/public/world');
const placementOutput = path.join(outputRoot, 'assets/vrbovec/V-B14/placement.json');
const assetManifestOutput = path.join(outputRoot, 'assets/vrbovec/V-B14/asset.json');
const terrainOutput = path.join(outputRoot, 'terrain/v-b14-reference-grid.json');
await Promise.all([
  mkdir(path.dirname(placementOutput), { recursive: true }),
  mkdir(path.dirname(terrainOutput), { recursive: true }),
]);
await Promise.all([
  copyFile(path.join(root, 'assets-src/buildings/vrbovec/V-B14/placement.json'), placementOutput),
  copyFile(path.join(root, 'assets-src/buildings/vrbovec/V-B14/asset.json'), assetManifestOutput),
  copyFile(path.join(root, 'runtime-assets/terrain/v-b14-reference-grid.json'), terrainOutput),
]);
console.log('Prepared the V-B14 placement, asset manifest and local terrain runtime files.');
