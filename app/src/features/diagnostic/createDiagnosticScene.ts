import {
  AmbientLight,
  AxesHelper,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three';
import type { BuildingPlacement } from '../../geo/placement.ts';
import { placementToThreeTranslation } from '../../geo/placement.ts';
import { createVb14Massing } from '../../assets/createVb14Massing.ts';
import { createTerrainMesh } from '../../terrain/createTerrainMesh.ts';
import type { TerrainGrid } from '../../terrain/terrainGrid.ts';
import type { Mesh, BufferGeometry, MeshStandardMaterial } from 'three';

export interface DiagnosticScene {
  scene: Scene;
  camera: PerspectiveCamera;
  target: Vector3;
  building: Group;
  terrainMesh: Mesh<BufferGeometry, MeshStandardMaterial>;
}

export function createDiagnosticScene(placement: BuildingPlacement, terrain: TerrainGrid): DiagnosticScene {
  const scene = new Scene();
  scene.background = new Color('#d7e0df');
  scene.add(new AmbientLight('#e7eee9', 1.85));

  const sun = new DirectionalLight('#fff0d6', 2.45);
  sun.position.set(placement.east_m + 38, placement.H_base_m - 300 + 52, -placement.north_m + 24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun);

  const ground = createTerrainMesh(terrain);
  ground.material.side = DoubleSide;
  ground.material.polygonOffset = true;
  ground.material.polygonOffsetFactor = 1;
  ground.material.polygonOffsetUnits = 1;
  scene.add(ground);

  const building = createVb14Massing(placement);
  scene.add(building);

  const translation = placementToThreeTranslation(placement);
  const axes = new AxesHelper(8);
  axes.position.set(translation.x, translation.y + 0.3, translation.z);
  scene.add(axes);

  const target = new Vector3(translation.x, translation.y + placement.height_to_roof_m * 0.44, translation.z);
  const camera = new PerspectiveCamera(50, 1, 0.1, 3000);
  camera.position.set(translation.x + 55, translation.y + 54, translation.z + 64);
  camera.lookAt(target);

  return { scene, camera, target, building, terrainMesh: ground };
}
