import './style.css';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createRenderer } from './core/createRenderer.ts';
import { createDiagnosticScene } from './features/diagnostic/createDiagnosticScene.ts';
import { fetchJson } from './streaming/fetchJson.ts';
import type { BuildingPlacement } from './geo/placement.ts';
import type { TerrainGrid } from './terrain/terrainGrid.ts';

function requiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required viewer element: ${selector}`);
  return element;
}

const host = requiredElement<HTMLElement>('#scene');
const status = requiredElement<HTMLElement>('#load-status');
const resetButton = requiredElement<HTMLButtonElement>('#reset-view');
const wireframeButton = requiredElement<HTMLButtonElement>('#toggle-wireframe');

const controller = new AbortController();
window.addEventListener('pagehide', () => controller.abort(), { once: true });
const format = (value: number, digits = 2): string => value.toFixed(digits);

async function start(): Promise<void> {
  try {
    status.textContent = 'Načítám umístění a výřez terénu…';
    const [placement, terrain] = await Promise.all([
      fetchJson<BuildingPlacement>('/world/assets/vrbovec/V-B14/placement.json', controller.signal),
      fetchJson<TerrainGrid>('/world/terrain/v-b14-reference-grid.json', controller.signal),
    ]);

    const diagnostic = createDiagnosticScene(placement, terrain);
    const handle = createRenderer(host, diagnostic.camera);
    const controls = new OrbitControls(diagnostic.camera, handle.renderer.domElement);
    controls.target.copy(diagnostic.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.minDistance = 13;
    controls.maxDistance = 260;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    const defaultPosition = diagnostic.camera.position.clone();
    const defaultTarget = diagnostic.target.clone();
    resetButton.addEventListener('click', () => {
      diagnostic.camera.position.copy(defaultPosition);
      controls.target.copy(defaultTarget);
      controls.update();
    });
    wireframeButton.addEventListener('click', () => {
      diagnostic.terrainMesh.material.wireframe = !diagnostic.terrainMesh.material.wireframe;
      wireframeButton.setAttribute('aria-pressed', String(diagnostic.terrainMesh.material.wireframe));
      wireframeButton.textContent = diagnostic.terrainMesh.material.wireframe ? 'Zobrazit povrch' : 'Zobrazit síť';
    });

    const translation = diagnostic.building.position;
    document.querySelector('#placement-coordinate')!.textContent =
      `E ${format(placement.east_m)} m · N ${format(placement.north_m)} m`;
    document.querySelector('#placement-world')!.textContent =
      `X ${format(translation.x)} · Y ${format(translation.y)} · Z ${format(translation.z)}`;
    document.querySelector('#placement-height')!.textContent =
      `${format(placement.H_base_m)} m Bpv → Three.js Y ${format(translation.y)} m`;
    document.querySelector('#placement-envelope')!.textContent =
      `${format(placement.width_m, 0)} × ${format(placement.depth_m, 0)} × ${format(placement.height_to_roof_m, 1)} m`;
    document.querySelector('#placement-angle')!.textContent =
      `${format(placement.angle_deg_ccw_from_east, 5)}° od východu CCW`;
    document.querySelector('#placement-wgs84')!.textContent =
      `${format(placement.lat, 7)}° N, ${format(placement.lon, 7)}° E`;
    document.querySelector('#terrain-elevation')!.textContent =
      `${format(Math.min(...terrain.elevation_m))}–${format(Math.max(...terrain.elevation_m))} m Bpv`;
    status.textContent = 'Scéna připravena';
    status.dataset.state = 'ready';

    const resizeObserver = new ResizeObserver(handle.resize);
    resizeObserver.observe(host);
    handle.renderer.setAnimationLoop(() => {
      controls.update();
      handle.renderer.render(diagnostic.scene, diagnostic.camera);
    });

    window.addEventListener('pagehide', () => {
      resizeObserver.disconnect();
      controls.dispose();
      handle.renderer.setAnimationLoop(null);
      handle.dispose();
    }, { once: true });
  } catch (error) {
    if (controller.signal.aborted) return;
    const message = error instanceof Error ? error.message : String(error);
    status.textContent = `Scénu se nepodařilo otevřít: ${message}`;
    status.dataset.state = 'error';
  }
}

if (new URLSearchParams(window.location.search).get('view') === 'asset-lab') {
  const shell = document.querySelector<HTMLElement>('.app-shell');
  if (!shell) throw new Error('The application shell is missing.');
  void import('./features/asset-lab/main.ts')
    .then(({ mountAssetLab }) => mountAssetLab(shell))
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      status.textContent = `Asset Lab se nepodařilo otevřít: ${message}`;
      status.dataset.state = 'error';
    });
} else {
  void start();
}
