export type LodLevel = 0 | 1 | 2 | 3;

export interface BuildingAssetManifest {
  id: string;
  revision: string;
  state: string;
  type: string;
  license: string | null;
  source: string | null;
  lods: Record<'0' | '1' | '2' | '3', string | null>;
  interior: string | null;
}

/** Resolve only the requested LOD. Null catalog entries stay as placeholders. */
export function resolveLodUrl(manifest: BuildingAssetManifest, level: LodLevel): string | null {
  const path = manifest.lods[String(level) as keyof BuildingAssetManifest['lods']];
  if (!path) return null;
  if (/^(https?:)?\/\//i.test(path)) return path;
  if (path.startsWith('/')) return path;
  return `/world/assets/vrbovec/${manifest.id}/${path}`;
}
