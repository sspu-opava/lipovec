import { WebGLRenderer } from 'three';
import type { PerspectiveCamera } from 'three';

export interface RendererHandle {
  renderer: WebGLRenderer;
  resize: () => void;
  dispose: () => void;
}

export function createRenderer(host: HTMLElement, camera: PerspectiveCamera): RendererHandle {
  const renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = 'srgb';
  renderer.shadowMap.enabled = true;
  renderer.domElement.className = 'world-canvas';
  renderer.domElement.setAttribute('aria-label', 'Diagnostická 3D scéna terénu a objektu V-B14');
  host.replaceChildren(renderer.domElement);

  const resize = (): void => {
    const { width, height } = host.getBoundingClientRect();
    const safeWidth = Math.max(1, Math.floor(width));
    const safeHeight = Math.max(1, Math.floor(height));
    camera.aspect = safeWidth / safeHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(safeWidth, safeHeight, false);
  };
  resize();

  return {
    renderer,
    resize,
    dispose: () => {
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
