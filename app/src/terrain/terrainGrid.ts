export interface TerrainGrid {
  id: string;
  source: string;
  vertical_datum: 'Bpv';
  pixel_size_m: number;
  cols: number;
  rows: number;
  east_at_col0_m: number;
  north_at_row0_m: number;
  elevation_m: readonly number[];
  limitations: string;
}

export function terrainElevationAt(grid: TerrainGrid, east: number, north: number): number {
  const col = (east - grid.east_at_col0_m) / grid.pixel_size_m;
  const row = (grid.north_at_row0_m - north) / grid.pixel_size_m;
  const x0 = Math.floor(col);
  const y0 = Math.floor(row);
  const x1 = x0 + 1;
  const y1 = y0 + 1;

  if (x0 < 0 || y0 < 0 || x1 >= grid.cols || y1 >= grid.rows) {
    throw new RangeError(`Terrain sample (${east}, ${north}) is outside ${grid.id}`);
  }

  const tx = col - x0;
  const ty = row - y0;
  const at = (x: number, y: number): number => grid.elevation_m[y * grid.cols + x]!;
  const northWest = at(x0, y0) * (1 - tx) + at(x1, y0) * tx;
  const southWest = at(x0, y1) * (1 - tx) + at(x1, y1) * tx;
  return northWest * (1 - ty) + southWest * ty;
}
