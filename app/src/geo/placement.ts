export const THREE_VERTICAL_OFFSET_M = 300;

export interface BuildingPlacement {
  id: string;
  name: string;
  district: string;
  east_m: number;
  north_m: number;
  lon: number;
  lat: number;
  H_base_m: number;
  H_min_m: number;
  H_max_m: number;
  width_m: number;
  depth_m: number;
  angle_deg_ccw_from_east: number;
  floors: number;
  height_to_roof_m: number;
  H_roof_m: number;
  dwellings: number;
  footprint_m2: number;
  coordinate_reference: string;
  vertical_datum: 'Bpv';
  footprint_local_EN_m: readonly (readonly [number, number])[];
}

export interface ThreeTranslation {
  x: number;
  y: number;
  z: number;
}

export function placementToThreeTranslation(placement: BuildingPlacement): ThreeTranslation {
  return {
    x: placement.east_m,
    y: placement.H_base_m - THREE_VERTICAL_OFFSET_M,
    z: -placement.north_m,
  };
}

export function placementAngleToThreeY(placement: BuildingPlacement): number {
  return placement.angle_deg_ccw_from_east * Math.PI / 180;
}

/** Rotate the source footprint around its recorded center using Three.js +Y rotation. */
export function footprintToThreeWorld(
  placement: BuildingPlacement,
): readonly (readonly [number, number, number])[] {
  const { x, y, z } = placementToThreeTranslation(placement);
  const angle = placementAngleToThreeY(placement);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  return placement.footprint_local_EN_m.map(([east, north]) => {
    const eastDelta = east - placement.east_m;
    const northDelta = north - placement.north_m;
    const localEast = eastDelta * cos + northDelta * sin;
    const localNorth = -eastDelta * sin + northDelta * cos;
    const localSouth = -localNorth;
    return [x + localEast * cos + localSouth * sin, y, z - localEast * sin + localSouth * cos] as const;
  });
}
