import { copyFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputRoot = path.join(root, 'app/public/world');
const placementOutput = path.join(outputRoot, 'assets/vrbovec/V-B14/placement.json');
const assetManifestOutput = path.join(outputRoot, 'assets/vrbovec/V-B14/asset.json');
const manifestSource = path.join(root, 'assets-src/buildings/vrbovec/V-B14/asset.json');
const modelSource = path.join(root, 'runtime-assets/buildings/vrbovec/V-B14');
const manifest = JSON.parse(await readFile(manifestSource, 'utf8'));
const terrainOutput = path.join(outputRoot, 'terrain/v-b14-reference-grid.json');
await Promise.all([
  mkdir(path.dirname(placementOutput), { recursive: true }),
  mkdir(path.dirname(terrainOutput), { recursive: true }),
]);
await Promise.all([
  copyFile(path.join(root, 'assets-src/buildings/vrbovec/V-B14/placement.json'), placementOutput),
  copyFile(manifestSource, assetManifestOutput),
  copyFile(path.join(root, 'runtime-assets/terrain/v-b14-reference-grid.json'), terrainOutput),
  ...Object.entries(manifest.lods).flatMap(([level, file]) => {
    if (file === null) return [];
    if (file !== `V-B14-lod${level}.glb`) throw new Error(`Invalid V-B14 LOD filename: ${file}`);
    return [copyFile(path.join(modelSource, file), path.join(path.dirname(assetManifestOutput), file))];
  }),
]);
console.log('Prepared the V-B14 placement, asset manifest, GLB exports and local terrain.');
