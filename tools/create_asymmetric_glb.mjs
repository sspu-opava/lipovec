import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'app/tests/assets/asymmetric-reference.glb');
const boxes = [
  { name: 'Main_reference_envelope', size: [22, 7.8, 16], center: [0, 3.9, 0], material: 0 },
  { name: 'South_facade_marker', size: [4.5, 0.34, 0.12], center: [-6.5, 1.7, 7.94], material: 1 },
  { name: 'East_facade_marker', size: [0.12, 2.1, 1.2], center: [10.94, 5.4, -5.5], material: 2 },
];

const faces = [
  { normal: [0, 0, 1], corners: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
  { normal: [0, 0, -1], corners: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
  { normal: [1, 0, 0], corners: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
  { normal: [-1, 0, 0], corners: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
  { normal: [0, 1, 0], corners: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
  { normal: [0, -1, 0], corners: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
];
const chunks = [];
const bufferViews = [];
const accessors = [];
const meshes = [];
let binaryLength = 0;

function append(data, target) {
  const padding = (4 - binaryLength % 4) % 4;
  if (padding) {
    chunks.push(Buffer.alloc(padding));
    binaryLength += padding;
  }
  const offset = binaryLength;
  chunks.push(data);
  binaryLength += data.length;
  const index = bufferViews.length;
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, target });
  return index;
}

for (const box of boxes) {
  const positions = [];
  const normals = [];
  const indices = [];
  const half = box.size.map((value) => value / 2);
  for (const [faceIndex, face] of faces.entries()) {
    const base = faceIndex * 4;
    for (const corner of face.corners) {
      positions.push(
        corner[0] * half[0],
        corner[1] * half[1],
        corner[2] * half[2],
      );
      normals.push(...face.normal);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const positionBuffer = Buffer.alloc(positions.length * 4);
  positions.forEach((value, index) => positionBuffer.writeFloatLE(value, index * 4));
  const normalBuffer = Buffer.alloc(normals.length * 4);
  normals.forEach((value, index) => normalBuffer.writeFloatLE(value, index * 4));
  const indexBuffer = Buffer.alloc(indices.length * 2);
  indices.forEach((value, index) => indexBuffer.writeUInt16LE(value, index * 2));

  const positionView = append(positionBuffer, 34962);
  const normalView = append(normalBuffer, 34962);
  const indexView = append(indexBuffer, 34963);
  const positionsByAxis = [0, 1, 2].map((axis) => positions.filter((_, index) => index % 3 === axis));
  const positionAccessor = accessors.length;
  accessors.push({
    bufferView: positionView,
    componentType: 5126,
    count: positions.length / 3,
    type: 'VEC3',
    min: positionsByAxis.map((axis) => Math.min(...axis)),
    max: positionsByAxis.map((axis) => Math.max(...axis)),
  });
  const normalAccessor = accessors.length;
  accessors.push({ bufferView: normalView, componentType: 5126, count: normals.length / 3, type: 'VEC3' });
  const indexAccessor = accessors.length;
  accessors.push({ bufferView: indexView, componentType: 5123, count: indices.length, type: 'SCALAR', min: [0], max: [23] });
  meshes.push({
    name: box.name,
    primitives: [{ attributes: { POSITION: positionAccessor, NORMAL: normalAccessor }, indices: indexAccessor, material: box.material }],
  });
}

const nodes = [{ name: 'V-B14_diagnostic_pivot', children: boxes.map((_, index) => index + 1) }];
boxes.forEach((box, index) => nodes.push({
  name: box.name,
  mesh: index,
  translation: box.center,
}));

const document = {
  asset: { version: '2.0', generator: 'Lipovec P1 asymmetric orientation fixture' },
  scene: 0,
  scenes: [{ name: 'Asymmetric placement test', nodes: [0] }],
  nodes,
  meshes,
  materials: [
    { name: 'Envelope', pbrMetallicRoughness: { baseColorFactor: [0.68, 0.72, 0.69, 1], metallicFactor: 0, roughnessFactor: 0.82 } },
    { name: 'South marker', pbrMetallicRoughness: { baseColorFactor: [0.96, 0.32, 0.08, 1], metallicFactor: 0, roughnessFactor: 0.7 } },
    { name: 'East marker', pbrMetallicRoughness: { baseColorFactor: [0.12, 0.42, 0.83, 1], metallicFactor: 0, roughnessFactor: 0.7 } },
  ],
  buffers: [{ byteLength: binaryLength }],
  bufferViews,
  accessors,
};

let json = Buffer.from(JSON.stringify(document), 'utf8');
const jsonPadding = (4 - json.length % 4) % 4;
if (jsonPadding) json = Buffer.concat([json, Buffer.alloc(jsonPadding, 0x20)]);
const binary = Buffer.concat(chunks);
const totalLength = 12 + 8 + json.length + 8 + binary.length;
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(totalLength, 8);
const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(json.length, 0);
jsonHeader.writeUInt32LE(0x4e4f534a, 4);
const binaryHeader = Buffer.alloc(8);
binaryHeader.writeUInt32LE(binary.length, 0);
binaryHeader.writeUInt32LE(0x004e4942, 4);

await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, Buffer.concat([header, jsonHeader, json, binaryHeader, binary]));
console.log(`Wrote ${path.relative(root, output)} (${totalLength} bytes).`);
