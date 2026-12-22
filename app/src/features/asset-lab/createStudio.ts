import {
  ACESFilmicToneMapping, AxesHelper, Color, DirectionalLight, Fog, GridHelper,
  HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Scene, Vector3,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createRenderer } from '../../core/createRenderer.ts';
import { disposeOwnedObject } from '../../debug/disposeOwnedObject.ts';
import { placementAngleToThreeY, placementToThreeTranslation } from '../../geo/placement.ts';
import type { BuildingPlacement } from '../../geo/placement.ts';

const views = {
  terrace: [-0.60, 0.18, 1],
  entrance: [0.55, 0.23, -1],
  gable: [-1, 0.10, 0.12],
  roof: [-0.59, 0.91, 1],
  detail: [-0.29, 0.21, 1],
} as const;
export type StudioView = keyof typeof views;

export function createStudio(host: HTMLElement, placement: BuildingPlacement) {
  const scene = new Scene();
  scene.background = new Color('#e1e6df');
  scene.fog = new Fog('#e1e6df', 42, 105);
  const origin = new Vector3().copy(placementToThreeTranslation(placement));
  const camera = new PerspectiveCamera(38, 1, 0.1, 220);
  const rendererHandle = createRenderer(host, camera);
  const { renderer } = rendererHandle;
  renderer.domElement.setAttribute('aria-label', 'Interaktivní 3D pohled na V-B14');
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.type = PCFShadowMap;

  const generator = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const reflections = generator.fromScene(room, 0.08);
  room.dispose();
  generator.dispose();
  scene.environment = reflections.texture;
  scene.environmentIntensity = 0.32;

  scene.add(new HemisphereLight('#e7efff', '#928275', 1.45));
  const sun = new DirectionalLight('#fff0d9', 2.45);
  sun.position.copy(origin).add(new Vector3(-19, 27, 24));
  sun.target.position.copy(origin);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const extent = Math.hypot(placement.width_m, placement.depth_m) * 0.73;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -extent;
  sun.shadow.camera.right = sun.shadow.camera.top = extent;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 90;
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00015;
  scene.add(sun, sun.target);

  const floor = new Mesh(new PlaneGeometry(190, 190),
    new MeshStandardMaterial({ color: '#b3b0a1', roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.copy(origin).add(new Vector3(0, -0.015, 0));
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new GridHelper(38, 38, '#7b8c83', '#a8afa5');
  grid.position.copy(origin).add(new Vector3(0, -0.005, 0));
  const axes = new AxesHelper(12);
  axes.position.copy(origin);
  grid.visible = axes.visible = false;
  scene.add(grid, axes);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.085;
  controls.minDistance = 7;
  controls.maxDistance = 145;
  controls.maxPolarAngle = Math.PI * 0.495;

  const angle = placementAngleToThreeY(placement);
  const up = new Vector3(0, 1, 0);
  const center = origin.clone().addScaledVector(up, placement.height_to_roof_m * 0.49);
  let currentView: StudioView | undefined;
  const fitView = (view: StudioView) => {
    const direction = new Vector3(...views[view]).normalize().applyAxisAngle(up, angle);
    const right = up.clone().cross(direction).normalize();
    const vertical = direction.clone().cross(right);
    const tangent = Math.tan(camera.fov * Math.PI / 360);
    const aim = view === 'detail'
      ? new Vector3(-placement.width_m * 0.36, 2.45, placement.depth_m * 0.46)
        .applyAxisAngle(up, angle).add(origin)
      : center;
    let distance = Math.max(8.7, 7.2 / camera.aspect);
    if (view !== 'detail') {
      distance = 0;
      for (const x of [-placement.width_m / 2, placement.width_m / 2]) {
        for (const z of [-placement.depth_m / 2, placement.depth_m / 2]) {
          for (const y of [0, placement.height_to_roof_m]) {
            const point = new Vector3(x, y, z).applyAxisAngle(up, angle).add(origin).sub(aim);
            const xDistance = Math.abs(point.dot(right)) / (tangent * camera.aspect * 0.83);
            const yDistance = Math.abs(point.dot(vertical)) / (tangent * 0.74);
            distance = Math.max(distance, point.dot(direction) + Math.max(xDistance, yDistance));
          }
        }
      }
    }
    controls.enableDamping = false;
    controls.update();
    camera.position.copy(aim).addScaledVector(direction, distance);
    controls.target.copy(aim);
    controls.update();
    controls.enableDamping = true;
    currentView = view;
  };
  controls.addEventListener('start', () => { currentView = undefined; });
  fitView('terrace');

  const observer = new ResizeObserver(() => {
    rendererHandle.resize();
    if (currentView) fitView(currentView);
  });
  observer.observe(host);

  return {
    scene, renderer, controls, camera, fitView,
    showGuides(visible: boolean) { grid.visible = axes.visible = visible; },
    dispose() {
      observer.disconnect();
      controls.dispose();
      renderer.setAnimationLoop(null);
      sun.shadow.dispose();
      reflections.dispose();
      disposeOwnedObject(scene);
      rendererHandle.dispose();
    },
  };
}
