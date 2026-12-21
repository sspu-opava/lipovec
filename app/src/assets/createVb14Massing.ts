import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
} from 'three';
import type { BuildingPlacement } from '../geo/placement.ts';
import { placementAngleToThreeY, placementToThreeTranslation } from '../geo/placement.ts';

function addBox(
  parent: Group,
  material: MeshStandardMaterial,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
): Mesh<BoxGeometry, MeshStandardMaterial> {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function createVb14Massing(placement: BuildingPlacement): Group {
  const group = new Group();
  group.name = placement.id;
  const translation = placementToThreeTranslation(placement);
  group.position.set(translation.x, translation.y, translation.z);
  group.rotation.y = placementAngleToThreeY(placement);
  group.userData = {
    id: placement.id,
    role: 'diagnostic-massing',
    width_m: placement.width_m,
    depth_m: placement.depth_m,
    height_m: placement.height_to_roof_m,
    vertical_datum: placement.vertical_datum,
  };

  const footprint = new Shape();
  const angle = placementAngleToThreeY(placement);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const localFootprint = placement.footprint_local_EN_m.slice(0, -1).map(([east, north]) => {
    const deltaEast = east - placement.east_m;
    const deltaNorth = north - placement.north_m;
    const localEast = deltaEast * cos + deltaNorth * sin;
    const localNorth = -deltaEast * sin + deltaNorth * cos;
    return [localEast, -localNorth] as const;
  });

  localFootprint.forEach(([x, z], index) => {
    if (index === 0) footprint.moveTo(x, z);
    else footprint.lineTo(x, z);
  });
  footprint.closePath();

  const foundation = new Mesh(
    new ShapeGeometry(footprint),
    new MeshStandardMaterial({ color: '#555b55', roughness: 0.88 }),
  );
  foundation.name = `${placement.id}-footprint`;
  foundation.position.y = 0.01;
  foundation.receiveShadow = true;
  group.add(foundation);

  const lowerMaterial = new MeshStandardMaterial({ color: '#c4b79e', roughness: 0.82 });
  const upperMaterial = new MeshStandardMaterial({ color: '#d9d3c5', roughness: 0.82 });
  const roofMaterial = new MeshStandardMaterial({ color: '#59645f', roughness: 0.75 });
  const accentMaterial = new MeshStandardMaterial({ color: '#68877e', roughness: 0.64 });
  const floorHeight = placement.height_to_roof_m / placement.floors;
  const roofHeight = 0.2;

  const lowerVolume = addBox(
    group,
    lowerMaterial,
    placement.width_m,
    floorHeight,
    placement.depth_m,
    0,
    floorHeight / 2,
    0,
  );
  lowerVolume.name = `${placement.id}-lower-volume`;
  const upperVolume = addBox(
    group,
    upperMaterial,
    placement.width_m,
    floorHeight - roofHeight,
    placement.depth_m,
    0,
    floorHeight + (floorHeight - roofHeight) / 2,
    0,
  );
  upperVolume.name = `${placement.id}-upper-volume`;
  const roof = addBox(
    group,
    roofMaterial,
    placement.width_m,
    roofHeight,
    placement.depth_m,
    0,
    placement.height_to_roof_m - roofHeight / 2,
    0,
  );
  roof.name = `${placement.id}-roof`;

  // This colored marker identifies the south-facing facade for orientation checks.
  const southMarker = addBox(
    group,
    accentMaterial,
    4.5,
    0.34,
    0.12,
    -placement.width_m / 2 + 4.5,
    1.7,
    placement.depth_m / 2 - 0.06,
  );
  southMarker.name = `${placement.id}-south-marker`;
  return group;
}
