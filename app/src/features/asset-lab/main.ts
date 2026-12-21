import './asset-lab.css';
import {
  AmbientLight,
  AxesHelper,
  Box3,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { BuildingAssetManifest, LodLevel } from '../../assets/assetManifest.ts';
import { resolveLodUrl } from '../../assets/assetManifest.ts';
import { createVb14Massing } from '../../assets/createVb14Massing.ts';
import { loadGlb, placeGlbScene } from '../../assets/loadGlb.ts';
import { createRenderer } from '../../core/createRenderer.ts';
import { disposeOwnedObject } from '../../debug/disposeOwnedObject.ts';
import { fetchJson } from '../../streaming/fetchJson.ts';
import type { BuildingPlacement } from '../../geo/placement.ts';
import asymmetricTestGlbUrl from '../../../tests/assets/asymmetric-reference.glb?url';

const placementUrl = '/world/assets/vrbovec/V-B14/placement.json';
const manifestUrl = '/world/assets/vrbovec/V-B14/asset.json';

function element<T extends HTMLElement>(parent: ParentNode, selector: string): T {
  const found = parent.querySelector<T>(selector);
  if (!found) throw new Error(`Missing Asset Lab element ${selector}`);
  return found;
}

function format(value: number, digits = 2): string {
  return value.toFixed(digits);
}

export async function mountAssetLab(shell: HTMLElement): Promise<void> {
  document.title = 'Kronika krajiny · Asset Lab V-B14';
  shell.className = 'lab-shell';
  shell.innerHTML = `
    <header class="lab-topbar">
      <a class="lab-brand" href="/" aria-label="Zpět na P0 souřadnicovou scénu">
        <span class="lab-brand-mark" aria-hidden="true">K</span>
        <span>Kronika krajiny</span>
      </a>
      <span class="lab-stage">P1 / ASSET LAB</span>
      <a class="lab-back" href="/">P0 souřadnicová scéna <span aria-hidden="true">↗</span></a>
    </header>
    <div class="lab-workspace">
      <aside class="lab-panel" aria-labelledby="lab-title">
        <div class="lab-heading">
          <p class="lab-eyebrow">Vrbovec · pilotní objekt</p>
          <h1 id="lab-title">Asset Lab</h1>
          <p>V-B14 · Rodinná terasa D</p>
        </div>
        <div class="lab-divider"></div>

        <section class="lab-section" aria-labelledby="lod-heading">
          <h2 id="lod-heading">Úroveň detailu</h2>
          <p class="lab-help">Načte se pouze zvolený LOD. Chybějící export ponechá hmotový placeholder.</p>
          <div class="lod-buttons" role="group" aria-label="Výběr LOD">
            <button type="button" class="lod-button" data-lod="0" aria-pressed="false">LOD 0</button>
            <button type="button" class="lod-button" data-lod="1" aria-pressed="false">LOD 1</button>
            <button type="button" class="lod-button" data-lod="2" aria-pressed="false">LOD 2</button>
            <button type="button" class="lod-button" data-lod="3" aria-pressed="false">LOD 3</button>
          </div>
          <div class="lab-state" id="asset-state">Kontroluji asset manifest…</div>
        </section>

        <section class="lab-section" aria-labelledby="test-heading">
          <h2 id="test-heading">Kontrola orientace</h2>
          <p class="lab-help">Nesouměrný testovací GLB označuje jižní fasádu oranžově a východní modře.</p>
          <button type="button" class="lab-button lab-button-accent" id="load-test-glb">Načíst testovací GLB</button>
          <button type="button" class="lab-button" id="reset-scene">Obnovit scénu</button>
        </section>

        <section class="lab-section" aria-labelledby="stats-heading">
          <h2 id="stats-heading">Statistiky vykreslení</h2>
          <dl class="lab-stats">
            <div><dt>Aktivní model</dt><dd id="stat-model">Placeholder</dd></div>
            <div><dt>Rozměrový obal</dt><dd id="stat-bounds">22 × 16 × 7,8 m</dd></div>
            <div><dt>Draw calls</dt><dd id="stat-calls">—</dd></div>
            <div><dt>Trojúhelníky</dt><dd id="stat-triangles">—</dd></div>
            <div><dt>FPS · aktuální</dt><dd id="stat-fps">—</dd></div>
            <div><dt>Čas načtení</dt><dd id="stat-load-time">—</dd></div>
          </dl>
        </section>

        <div class="lab-note">FPS je okamžitý údaj konkrétního prohlížeče a zařízení; není to výkonový benchmark.</div>
      </aside>

      <section class="lab-viewport" aria-label="Prohlížeč architektonického assetu">
        <div id="lab-canvas"></div>
        <div class="lab-viewport-title"><span>V-B14</span><span class="lab-view-separator">/</span><span id="viewport-model">Massing placeholder</span></div>
        <div class="lab-status" id="lab-status" role="status" aria-live="polite">Připravuji světlo a kameru…</div>
        <div class="lab-axis-legend"><span><i class="axis-east"></i>+X východ</span><span><i class="axis-south"></i>+Z jih</span></div>
      </section>
    </div>
    <footer class="lab-footer">
      <span>Rozměry, pivot a orientace vycházejí z neměněného <code>placement.json</code>.</span>
      <span id="asset-license">Licence a dostupné exporty se řídí <code>asset.json</code>.</span>
    </footer>
  `;

  const status = element<HTMLElement>(shell, '#lab-status');
  const manifestState = element<HTMLElement>(shell, '#asset-state');
  const canvasHost = element<HTMLElement>(shell, '#lab-canvas');
  const resetButton = element<HTMLButtonElement>(shell, '#reset-scene');
  const testButton = element<HTMLButtonElement>(shell, '#load-test-glb');
  const lodButtons = Array.from(shell.querySelectorAll<HTMLButtonElement>('[data-lod]'));
  const outerController = new AbortController();
  window.addEventListener('pagehide', () => outerController.abort(), { once: true });

  try {
    const [placement, manifest] = await Promise.all([
      fetchJson<BuildingPlacement>(placementUrl, outerController.signal),
      fetchJson<BuildingAssetManifest>(manifestUrl, outerController.signal),
    ]);
    if (outerController.signal.aborted) return;

    const scene = new Scene();
    scene.background = new Color('#d8e0df');
    scene.add(new AmbientLight('#e4ece7', 0.85));
    scene.add(new HemisphereLight('#d9e7f2', '#6b6657', 1.65));

    const translation = new Vector3(placement.east_m, placement.H_base_m - 300, -placement.north_m);
    const sunlight = new DirectionalLight('#fff0d6', 2.45);
    sunlight.position.copy(translation).add(new Vector3(-28, 42, 34));
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(1024, 1024);
    sunlight.target.position.copy(translation);
    scene.add(sunlight, sunlight.target);

    const floor = new Mesh(
      new PlaneGeometry(110, 110),
      new MeshStandardMaterial({ color: '#b8c0b9', roughness: 0.96 }),
    );
    floor.name = 'asset-lab-floor';
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(translation.x, translation.y - 0.04, translation.z);
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new GridHelper(110, 55, '#74877f', '#9ca9a2');
    grid.name = 'asset-lab-grid';
    grid.position.copy(translation).add(new Vector3(0, -0.02, 0));
    scene.add(grid);

    const axes = new AxesHelper(12);
    axes.name = 'asset-lab-axes';
    axes.position.copy(translation);
    scene.add(axes);

    let activeRoot = createVb14Massing(placement);
    scene.add(activeRoot);
    let activeLabel = 'Massing placeholder';
    let activeRequest: AbortController | null = null;

    const target = translation.clone().add(new Vector3(0, placement.height_to_roof_m * 0.46, 0));
    const camera = new PerspectiveCamera(50, 1, 0.1, 1500);
    const initialCameraPosition = translation.clone().add(new Vector3(42, 31, 48));
    camera.position.copy(initialCameraPosition);
    camera.lookAt(target);

    const rendererHandle = createRenderer(canvasHost, camera);
    const controls = new OrbitControls(camera, rendererHandle.renderer.domElement);
    controls.target.copy(target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.minDistance = 11;
    controls.maxDistance = 180;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    const replaceRoot = (next: Group, label: string): void => {
      scene.remove(activeRoot);
      disposeOwnedObject(activeRoot);
      activeRoot = next;
      activeLabel = label;
      scene.add(activeRoot);
      element<HTMLElement>(shell, '#stat-model').textContent = label;
      element<HTMLElement>(shell, '#viewport-model').textContent = label;
    };

    const restorePlaceholder = (): void => {
      if (activeRequest) {
        activeRequest.abort();
        activeRequest = null;
      }
      if (activeRoot.userData.role !== 'diagnostic-massing') {
        replaceRoot(createVb14Massing(placement), 'Massing placeholder');
      }
    };

    const loadModel = async (url: string, label: string): Promise<void> => {
      activeRequest?.abort();
      const request = new AbortController();
      activeRequest = request;
      const started = performance.now();
      status.dataset.state = 'loading';
      status.textContent = `Načítám ${label}…`;
      try {
        const gltf = await loadGlb(url, request.signal);
        if (request.signal.aborted) {
          disposeOwnedObject(gltf.scene);
          return;
        }

        const box = new Box3().setFromObject(gltf.scene);
        const bounds = box.getSize(new Vector3());
        const expected = [placement.width_m, placement.height_to_roof_m, placement.depth_m];
        const actual = [bounds.x, bounds.y, bounds.z];
        const mismatch = actual.some((value, index) => Math.abs(value - expected[index]!) > 0.02);
        const duration = performance.now() - started;
        if (mismatch) {
          disposeOwnedObject(gltf.scene);
          throw new Error(`Obal GLB ${format(bounds.x, 3)} × ${format(bounds.z, 3)} × ${format(bounds.y, 3)} m neodpovídá placement.json.`);
        }

        const placed = placeGlbScene(gltf.scene, placement);
        replaceRoot(placed, label);
        element<HTMLElement>(shell, '#stat-load-time').textContent = `${format(duration, 1)} ms`;
        element<HTMLElement>(shell, '#stat-bounds').textContent = `${format(bounds.x, 2)} × ${format(bounds.z, 2)} × ${format(bounds.y, 2)} m`;
        status.dataset.state = 'ready';
        status.textContent = `${label} načten. Pivot a rozměrový obal odpovídají placement.json.`;
      } catch (error) {
        if (request.signal.aborted) return;
        const message = error instanceof Error ? error.message : String(error);
        restorePlaceholder();
        element<HTMLElement>(shell, '#stat-load-time').textContent = `${format(performance.now() - started, 1)} ms`;
        status.dataset.state = 'error';
        status.textContent = `${label} se nepodařilo načíst; zobrazen placeholder. ${message}`;
      }
    };

    lodButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const value = Number(button.dataset.lod) as LodLevel;
        for (const candidate of lodButtons) candidate.setAttribute('aria-pressed', String(candidate === button));
        const url = resolveLodUrl(manifest, value);
        if (!url) {
          restorePlaceholder();
          activeLabel = 'Massing placeholder';
          element<HTMLElement>(shell, '#stat-model').textContent = activeLabel;
          element<HTMLElement>(shell, '#viewport-model').textContent = activeLabel;
          element<HTMLElement>(shell, '#stat-bounds').textContent = '22 × 16 × 7,8 m';
          element<HTMLElement>(shell, '#stat-load-time').textContent = '—';
          status.dataset.state = 'placeholder';
          status.textContent = `LOD ${value} zatím nemá GLB export; ponechán hmotový placeholder.`;
          return;
        }
        void loadModel(url, `V-B14 LOD ${value}`);
      });
    });

    testButton.addEventListener('click', () => {
      for (const candidate of lodButtons) candidate.setAttribute('aria-pressed', 'false');
      void loadModel(asymmetricTestGlbUrl, 'Nesouměrný testovací GLB');
    });

    resetButton.addEventListener('click', () => {
      restorePlaceholder();
      for (const button of lodButtons) button.setAttribute('aria-pressed', 'false');
      camera.position.copy(initialCameraPosition);
      controls.target.copy(target);
      controls.update();
      element<HTMLElement>(shell, '#stat-load-time').textContent = '—';
      element<HTMLElement>(shell, '#stat-bounds').textContent = '22 × 16 × 7,8 m';
      status.dataset.state = 'ready';
      status.textContent = 'Scéna obnovena na hmotový placeholder.';
    });

    const missingLods = ([0, 1, 2, 3] as const).filter((level) => !resolveLodUrl(manifest, level));
    manifestState.textContent = missingLods.length === 4
      ? 'Všechny LOD exporty jsou zatím nedostupné; stránka je nepřednačítá.'
      : `${4 - missingLods.length} ze 4 LOD exportů je připraveno.`;
    element<HTMLElement>(shell, '#asset-license').textContent = manifest.license
      ? `Licence: ${manifest.license}`
      : 'Licence a zdrojové soubory architektonického modelu zatím nejsou přiděleny.';
    status.dataset.state = 'ready';
    status.textContent = 'Asset Lab připraven. Orbitujte tažením a přibližte kolečkem.';

    let frameCount = 0;
    let fpsWindowStart = performance.now();
    let previousStatsTime = fpsWindowStart;
    const resizeObserver = new ResizeObserver(rendererHandle.resize);
    resizeObserver.observe(canvasHost);
    rendererHandle.renderer.setAnimationLoop((time) => {
      controls.update();
      rendererHandle.renderer.render(scene, camera);
      frameCount += 1;
      if (time - previousStatsTime >= 500) {
        const elapsed = Math.max(1, time - fpsWindowStart);
        const fps = Math.round(frameCount * 1000 / elapsed);
        element<HTMLElement>(shell, '#stat-fps').textContent = `${fps}`;
        element<HTMLElement>(shell, '#stat-calls').textContent = `${rendererHandle.renderer.info.render.calls}`;
        element<HTMLElement>(shell, '#stat-triangles').textContent = rendererHandle.renderer.info.render.triangles.toLocaleString('cs-CZ');
        frameCount = 0;
        fpsWindowStart = time;
        previousStatsTime = time;
      }
    });

    window.addEventListener('pagehide', () => {
      outerController.abort();
      activeRequest?.abort();
      resizeObserver.disconnect();
      controls.dispose();
      rendererHandle.renderer.setAnimationLoop(null);
      disposeOwnedObject(scene);
      rendererHandle.dispose();
    }, { once: true });
  } catch (error) {
    if (outerController.signal.aborted) return;
    const message = error instanceof Error ? error.message : String(error);
    status.dataset.state = 'error';
    status.textContent = `Asset Lab se nepodařilo inicializovat: ${message}`;
    manifestState.textContent = 'Runtime placement nebo manifest nejsou dostupné.';
  }
}
