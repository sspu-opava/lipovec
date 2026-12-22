import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Run after npm run build with the path to an installed Chromium executable.
const executable = process.argv[2];
if (!executable) throw new Error('Provide the path to a Chromium or Chrome executable.');
const screenshot = process.argv[3];
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const tempRoot = path.resolve(tmpdir());
const profile = await mkdtemp(path.join(tempRoot, 'lipovec-p2-'));
const index = await readFile(path.join(dist, 'index.html'), 'utf8');
const mime = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript'], ['.css', 'text/css'],
  ['.json', 'application/json'], ['.glb', 'model/gltf-binary'], ['.svg', 'image/svg+xml'],
]);

// Keep the load event pending until the script has exercised the production entry point.
const probe = String.raw`
<img src="/__wait-for-smoke" alt="" hidden>
<script type="module">
  const element = (selector) => document.querySelector(selector);
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const waitFor = async (label, condition) => {
    const until = performance.now() + 8500;
    while (performance.now() < until) {
      if (condition()) return;
      if (element('#lab-status')?.dataset.state === 'error') {
        throw new Error(label + ': ' + element('#lab-status').textContent);
      }
      await delay(50);
    }
    throw new Error('Timed out: ' + label);
  };
  const isReady = () => element('#lab-status')?.dataset.state === 'ready';
  const active = (level) => element('[data-lod="' + level + '"]')?.getAttribute('aria-pressed') === 'true';
  const triangles = () => +element('#stat-triangles')?.textContent?.replace(/[^0-9]/g, '');
  const report = document.createElement('pre');
  report.id = 'smoke-result';
  report.hidden = true;
  document.body.append(report);
  try {
    await waitFor('default LOD 1 rendered', () => isReady() && active(1) && triangles() > 2);
    const initialDownloads = performance.getEntriesByType('resource')
      .filter(({ name }) => /V-B14-lod[0-3]\.glb$/.test(name)).map(({ name }) => name.split('/').pop());
    if (initialDownloads.join() !== 'V-B14-lod1.glb') throw new Error('Unexpected initial GLB fetches: ' + initialDownloads);
    const gl = element('#lab-canvas canvas').getContext('webgl2');
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const initial = {
      triangles: triangles(),
      calls: +element('#stat-calls').textContent,
      fps: +element('#stat-fps').textContent,
      load: element('#stat-load-time').textContent,
    };
    element('[data-view="detail"]').click();
    await waitFor('detail action loads LOD 0', () => isReady() && active(0));
    element('[data-view="entrance"]').click();
    for (const level of [2, 3]) {
      element('[data-lod="' + level + '"]').click();
      await waitFor('LOD ' + level, () => isReady() && active(level));
    }
    element('#load-test-glb').click();
    await waitFor('orientation fixture', () => isReady() && element('#viewport-model').textContent === 'Test orientace');
    const fetchModel = window.fetch;
    window.fetch = (input, options) => String(input).endsWith('V-B14-lod2.glb')
      ? Promise.resolve(new Response('Missing model', { status: 404 }))
      : fetchModel(input, options);
    element('[data-lod="2"]').click();
    await waitFor('error fallback', () => element('#lab-status').dataset.state === 'error'
      && element('#viewport-model').textContent.includes('náhradní objem'));
    window.fetch = fetchModel;
    element('[data-lod="1"]').click();
    await waitFor('recovery after failure', () => isReady() && active(1));
    if (element('#lab-guides').checked) element('#lab-guides').click();
    element('[data-view="terrace"]').click();
    await delay(350);
    report.textContent = JSON.stringify({
      passed: true, checks: ['initial render', 'detail', 'all LODs', 'orientation', '404 fallback', 'recovery'],
      browser: navigator.userAgent, renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      viewport: [innerWidth, innerHeight], initial,
    });
  } catch (error) {
    report.textContent = JSON.stringify({ passed: false, error: String(error) });
  } finally {
    await fetch('/__finish-smoke');
  }
</script>`;

let held;
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://127.0.0.1');
  if (pathname === '/__wait-for-smoke') {
    held = res;
    return;
  }
  if (pathname === '/__finish-smoke') {
    held?.writeHead(204).end();
    res.writeHead(204).end();
    return;
  }
  if (pathname === '/') {
    res.writeHead(200, { 'Content-Type': mime.get('.html') }).end(index.replace('</body>', probe + '</body>'));
    return;
  }
  const file = path.resolve(dist, '.' + pathname);
  if (!file.startsWith(dist)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime.get(path.extname(file)) ?? 'application/octet-stream' })
      .end(data);
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end();
  }
});

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const url = `http://127.0.0.1:${server.address().port}/?view=asset-lab`;
  const browser = spawn(executable, [
    '--headless', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    `--user-data-dir=${profile}`, '--window-size=1360,820', '--timeout=25000', '--dump-dom',
    ...(screenshot ? [`--screenshot=${path.resolve(screenshot)}`] : []), url,
  ], { windowsHide: true });
  let html = '';
  let stderr = '';
  browser.stdout.setEncoding('utf8').on('data', (data) => { html += data; });
  browser.stderr.setEncoding('utf8').on('data', (data) => { stderr += data; });
  const timer = setTimeout(() => browser.kill(), 32000);
  try {
    const code = await new Promise((resolve, reject) => {
      browser.once('error', reject);
      browser.once('close', resolve);
    });
    assert.equal(code, 0, stderr);
    const match = html.match(/<pre id="smoke-result" hidden="">([^<]+)<\/pre>/);
    assert.ok(match, `Chromium returned no test result: ${stderr}`);
    const result = JSON.parse(match[1]);
    console.log(JSON.stringify(result, null, 2));
    assert.ok(result.passed, result.error);
  } finally {
    clearTimeout(timer);
  }
} finally {
  held?.end();
  server.closeAllConnections();
  server.close();
  if (path.dirname(path.resolve(profile)) === tempRoot && path.basename(profile).startsWith('lipovec-p2-')) {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
