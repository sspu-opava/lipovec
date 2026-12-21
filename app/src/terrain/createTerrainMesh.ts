import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import type { TerrainGrid } from './terrainGrid.ts';

export function createTerrainGeometry(grid: TerrainGrid): BufferGeometry {
  if (grid.elevation_m.length !== grid.cols * grid.rows) {
    throw new Error(`Terrain grid ${grid.id} has an invalid sample count`);
  }

  const positions = new Float32Array(grid.elevation_m.length * 3);
  const colors = new Float32Array(grid.elevation_m.length * 3);
  const indices: number[] = [];
  const min = Math.min(...grid.elevation_m);
  const max = Math.max(...grid.elevation_m);
  const low = new Color('#718568');
  const high = new Color('#c4b995');

  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      const sample = row * grid.cols + col;
      const offset = sample * 3;
      const elevation = grid.elevation_m[sample]!;
      const t = max === min ? 0.5 : (elevation - min) / (max - min);
      const shade = low.clone().lerp(high, t);

      positions[offset] = grid.east_at_col0_m + col * grid.pixel_size_m;
      positions[offset + 1] = elevation - 300;
      positions[offset + 2] = -(grid.north_at_row0_m - row * grid.pixel_size_m);
      colors[offset] = shade.r;
      colors[offset + 1] = shade.g;
      colors[offset + 2] = shade.b;

      if (row + 1 < grid.rows && col + 1 < grid.cols) {
        const south = sample + grid.cols;
        indices.push(sample, south, sample + 1, sample + 1, south, south + 1);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createTerrainMesh(grid: TerrainGrid): Mesh<BufferGeometry, MeshStandardMaterial> {
  const material = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.94,
    wireframe: false,
  });
  const mesh = new Mesh(createTerrainGeometry(grid), material);
  mesh.name = grid.id;
  mesh.receiveShadow = true;
  return mesh;
}
