import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const inputPath = path.join(root, 'legacy/kronika-2050/generated/scene-data.json');
const placementPath = path.join(root, 'assets-src/buildings/vrbovec/V-B14/placement.json');
const outputPath = path.join(root, 'runtime-assets/terrain/v-b14-reference-grid.json');
const [sceneText, placementText] = await Promise.all([
  readFile(inputPath, 'utf8'),
  readFile(placementPath, 'utf8'),
]);
const source = JSON.parse(sceneText);
const placement = JSON.parse(placementText);
const meta = source.meta;

if (!meta || meta.height_encoding !== '220+230*uint16/65535' || meta.vertical_datum !== 'Bpv') {
  throw new Error('The reference terrain encoding or vertical datum is not the expected P0 baseline.');
}

const eastAtCol0 = -807;
const northAtRow0 = 367;
const pixelSize = meta.pixel_size_m;
const cols = 64;
const rows = 64;
const startCol = (eastAtCol0 - meta.pixel_center_upper_left_EN[0]) / pixelSize;
const startRow = (meta.pixel_center_upper_left_EN[1] - northAtRow0) / pixelSize;
if (!Number.isInteger(startCol) || !Number.isInteger(startRow)) {
  throw new Error('The requested terrain window must align to the original 2 m sample centers.');
}

const bytes = Buffer.from(source.height, 'base64');
if (bytes.length !== meta.grid_cols * meta.grid_rows * 2) {
  throw new Error('The decoded reference height grid does not match its metadata.');
}

const elevation = [];
for (let row = 0; row < rows; row += 1) {
  for (let col = 0; col < cols; col += 1) {
    const sourceRow = startRow + row;
    const sourceCol = startCol + col;
    const sample = bytes.readUInt16LE((sourceRow * meta.grid_cols + sourceCol) * 2);
    elevation.push(220 + 230 * sample / 65535);
  }
}

const grid = {
  id: 'vrbovec-v-b14-dmr-reference',
  source: 'legacy/kronika-2050/generated/scene-data.json#height',
  vertical_datum: 'Bpv',
  pixel_size_m: pixelSize,
  cols,
  rows,
  east_at_col0_m: eastAtCol0,
  north_at_row0_m: northAtRow0,
  elevation_m: elevation,
  limitations: '2 m sample spacing from the registered reference terrain grid for visual QA only; not a statement of survey accuracy. The source combines DMR 5G samples with documented interpolation outside detailed coverage.',
};

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(grid, null, 2)}\n`, 'utf8');
console.log(`Wrote ${path.relative(root, outputPath)} (${cols} × ${rows}, ${Math.min(...elevation).toFixed(2)}–${Math.max(...elevation).toFixed(2)} m Bpv).`);
