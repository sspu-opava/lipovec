import './asset-lab.css';
import { Mesh, MeshStandardMaterial, type Group } from 'three';
import type { BuildingAssetManifest, LodLevel } from '../../assets/assetManifest.ts';
import { resolveLodUrl } from '../../assets/assetManifest.ts';
import { createVb14Massing } from '../../assets/createVb14Massing.ts';
import { loadGlb, placeGlbScene, validateGlbEnvelope } from '../../assets/loadGlb.ts';
import { disposeOwnedObject } from '../../debug/disposeOwnedObject.ts';
import type { BuildingPlacement } from '../../geo/placement.ts';
import { fetchJson } from '../../streaming/fetchJson.ts';
import { createStudio, type StudioView } from './createStudio.ts';
import orientationTestUrl from '../../../tests/assets/asymmetric-reference.glb?url';

const assetDirectory = '/world/assets/vrbovec/V-B14';
const levels = [0, 1, 2, 3] as const;
const defaultLod: LodLevel = 1;
const lodDescriptions = ['Detail fasády', 'Výchozí prohlídka', 'Střední vzdálenost', 'Silueta'];
const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });

function element<T extends HTMLElement>(parent: ParentNode, selector: string): T {
  const found = parent.querySelector<T>(selector);
  if (!found) throw new Error(`Missing Asset Lab element ${selector}`);
  return found;
}

export async function mountAssetLab(shell: HTMLElement): Promise<void> {
  document.title = 'V-B14 · Rodinná terasa D';
  shell.className = 'lab-shell';
  shell.innerHTML = `
    <header class="lab-topbar">
      <a class="lab-brand" href="/"><span aria-hidden="true">K</span> Kronika krajiny</a>
      <a class="lab-back" href="/">Terén a souřadnice <span aria-hidden="true">↗</span></a>
    </header>
    <main class="lab-workspace">
      <section class="lab-viewport" aria-label="Prohlídka architektonické studie">
        <div id="lab-canvas"></div>
        <div class="lab-viewport-title" id="viewport-model">V-B14</div>
        <div class="lab-status" id="lab-status" role="status">Načítám architektonický model…</div>
      </section>
      <aside class="lab-panel" aria-labelledby="lab-title">
        <div class="lab-heading">
          <p class="lab-eyebrow">Vrbovec / V-B14</p>
          <h1 id="lab-title">Rodinná terasa&nbsp;D</h1>
          <p>Čtyři byty pod jednou střechou</p>
        </div>
        <section class="lab-section" aria-labelledby="views-heading">
          <h2 id="views-heading">Pohledy</h2>
          <div class="lab-views" role="group" aria-labelledby="views-heading">
            <button type="button" class="lab-button" data-view="terrace">Jižní terasy</button>
            <button type="button" class="lab-button" data-view="entrance">Severní vstupy</button>
            <button type="button" class="lab-button" data-view="gable">Západní štít</button>
            <button type="button" class="lab-button" data-view="roof">Nadhled</button>
            <button type="button" class="lab-button lab-button-detail" data-view="detail">Detail terasy · LOD 0</button>
          </div>
          <p class="lab-help">Tažením otáčíte model, kolečkem měníte přiblížení.</p>
        </section>
        <section class="lab-section" aria-labelledby="lod-heading">
          <h2 id="lod-heading">Úroveň detailu</h2>
          <div class="lod-buttons" role="group" aria-labelledby="lod-heading">
            ${levels.map((level) => `<button type="button" class="lab-button" data-lod="${level}" title="${lodDescriptions[level]}" aria-pressed="false" disabled>LOD ${level}</button>`).join('')}
          </div>
          <p class="lab-help" id="asset-state"></p>
        </section>
        <details class="lab-section lab-diagnostics">
          <summary>Diagnostika modelu</summary>
          <dl class="lab-stats">
            <div><dt>Obal</dt><dd id="stat-bounds">—</dd></div>
            <div><dt>Načtení a dekódování</dt><dd id="stat-load-time">—</dd></div>
            <div><dt>Draw calls</dt><dd id="stat-calls">—</dd></div>
            <div><dt>Trojúhelníky ve scéně</dt><dd id="stat-triangles">—</dd></div>
            <div><dt>FPS</dt><dd id="stat-fps">—</dd></div>
            <div><dt>Základna</dt><dd id="stat-elevation">—</dd></div>
          </dl>
          <label class="lab-guides"><input type="checkbox" id="lab-guides"> Metrová mřížka a osy (+X východ, +Z jih)</label>
          <button type="button" class="lab-button lab-test" id="load-test-glb">Spustit test orientace</button>
          <p class="lab-help">V testu označuje oranžová jih a modrá východ.</p>
        </details>
        <p class="lab-note" id="asset-revision">Architektonický model</p>
      </aside>
    </main>
  `;

  const status = element(shell, '#lab-status');
  const viewportModel = element(shell, '#viewport-model');
  const manifestState = element(shell, '#asset-state');
  const testButton = element<HTMLButtonElement>(shell, '#load-test-glb');
  const guides = element<HTMLInputElement>(shell, '#lab-guides');
  const statBounds = element(shell, '#stat-bounds');
  const statLoad = element(shell, '#stat-load-time');
  const statFps = element(shell, '#stat-fps');
  const statCalls = element(shell, '#stat-calls');
  const statTriangles = element(shell, '#stat-triangles');
  const lodButtons = Array.from(shell.querySelectorAll<HTMLButtonElement>('[data-lod]'));
  const viewButtons = Array.from(shell.querySelectorAll<HTMLButtonElement>('[data-view]'));
  const lifetime = new AbortController();
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) lifetime.abort();
  });

  try {
    const [placement, manifest] = await Promise.all([
      fetchJson<BuildingPlacement>(`${assetDirectory}/placement.json`, lifetime.signal),
      fetchJson<BuildingAssetManifest>(`${assetDirectory}/asset.json`, lifetime.signal),
    ]);
    if (lifetime.signal.aborted) return;
    if (manifest.id !== placement.id) throw new Error('Manifest a umístění uvádějí různé budovy.');

    const studio = createStudio(element(shell, '#lab-canvas'), placement);
    const { scene, renderer, controls, camera } = studio;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const envelopeText = (width: number, depth: number, height: number) =>
      `${[width, depth, height].map((value) => number.format(value)).join(' × ')} m`;
    const placementEnvelope = envelopeText(placement.width_m, placement.depth_m, placement.height_to_roof_m);
    statBounds.textContent = placementEnvelope;
    element(shell, '#stat-elevation').textContent = `${number.format(placement.H_base_m)} m Bpv`;
    element(shell, '#asset-revision').textContent = `Architektonický model · revize ${manifest.revision}`;

    let activeRoot: Group | undefined;
    let activeLod: LodLevel | undefined;
    let activeRequest: AbortController | undefined;
    const setStatus = (state: string, message: string) => {
      status.dataset.state = state;
      status.textContent = message;
    };
    const replaceRoot = (next: Group, label: string, level?: LodLevel) => {
      if (activeRoot) {
        scene.remove(activeRoot);
        disposeOwnedObject(activeRoot);
      }
      activeRoot = next;
      activeLod = level;
      scene.add(next);
      renderer.shadowMap.needsUpdate = true;
      viewportModel.textContent = label;
      lodButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === level)));
    };
    const showFallback = () => {
      replaceRoot(createVb14Massing(placement), 'V-B14 · náhradní objem');
      statBounds.textContent = placementEnvelope;
    };
    lifetime.signal.addEventListener('abort', () => {
      activeRequest?.abort();
      studio.dispose();
    }, { once: true });

    const loadModel = async (url: string, label: string, level?: LodLevel): Promise<void> => {
      activeRequest?.abort();
      const request = new AbortController();
      activeRequest = request;
      const started = performance.now();
      let candidate: Group | undefined;
      setStatus('loading', `Načítám ${label}…`);
      statLoad.textContent = '—';
      try {
        const gltf = await loadGlb(url, request.signal);
        candidate = gltf.scene;
        if (request.signal.aborted) return;
        const bounds = validateGlbEnvelope(candidate, placement);
        const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        candidate.traverse((object) => {
          if (!(object instanceof Mesh)) return;
          object.castShadow = true;
          object.receiveShadow = true;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            if (!(material instanceof MeshStandardMaterial)) continue;
            for (const texture of [material.map, material.normalMap, material.roughnessMap]) {
              if (texture) texture.anisotropy = anisotropy;
            }
          }
        });
        const placed = placeGlbScene(candidate, placement);
        replaceRoot(placed, label, level);
        candidate = undefined;
        statBounds.textContent = envelopeText(bounds.x, bounds.z, bounds.y);
        statLoad.textContent = `${number.format(performance.now() - started)} ms`;
        setStatus('ready', level === undefined ? 'Oranžová označuje jih, modrá východ.' : '');
      } catch (error) {
        if (request.signal.aborted) return;
        showFallback();
        const message = error instanceof Error ? error.message : String(error);
        setStatus('error', `${label} se nepodařilo načíst. Zobrazuji náhradní objem. ${message}`);
      } finally {
        if (candidate) disposeOwnedObject(candidate);
        if (activeRequest === request) activeRequest = undefined;
      }
    };

    const selectLod = (level: LodLevel) => {
      if (level === activeLod) {
        activeRequest?.abort();
        setStatus('ready', '');
        return;
      }
      const url = resolveLodUrl(manifest, level);
      if (url) void loadModel(url, `V-B14 · LOD ${level}`, level);
    };
    lodButtons.forEach((button, index) => {
      const level = levels[index]!;
      button.disabled = !resolveLodUrl(manifest, level);
      button.addEventListener('click', () => selectLod(level));
    });
    const available = levels.filter((level) => resolveLodUrl(manifest, level));
    const initialLod = available.includes(defaultLod) ? defaultLod : available[0];
    manifestState.textContent = initialLod === undefined ? 'Žádný export není k dispozici.' : 'LOD 0 ukazuje nejvíc detailů.';

    viewButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const view = button.dataset.view as StudioView;
        studio.fitView(view);
        if (view === 'detail') selectLod(0);
      });
    });
    guides.addEventListener('change', () => studio.showGuides(guides.checked));
    testButton.addEventListener('click', () => {
      studio.showGuides(true);
      guides.checked = true;
      studio.fitView('terrace');
      void loadModel(orientationTestUrl, 'Test orientace');
    });

    let frames = 0;
    let since = performance.now();
    renderer.setAnimationLoop((time) => {
      controls.update();
      renderer.render(scene, camera);
      frames++;
      if (time - since >= 750) {
        const stats = renderer.info.render;
        statFps.textContent = number.format(Math.round(frames * 1000 / (time - since)));
        statCalls.textContent = number.format(stats.calls);
        statTriangles.textContent = number.format(stats.triangles);
        frames = 0;
        since = time;
      }
    });
    if (initialLod === undefined) {
      showFallback();
      setStatus('error', 'Manifest neobsahuje žádný dostupný model.');
    } else {
      selectLod(initialLod);
    }
  } catch (error) {
    if (lifetime.signal.aborted) return;
    lifetime.abort();
    const message = error instanceof Error ? error.message : String(error);
    status.dataset.state = 'error';
    status.textContent = `Prohlížeč modelu se nepodařilo otevřít. ${message}`;
  }
}
