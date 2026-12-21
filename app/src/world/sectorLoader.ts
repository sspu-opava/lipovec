import { fetchJson } from '../streaming/fetchJson.ts';

export interface SectorDescriptor {
  id: string;
  url: string;
}

/** Loads one geographic sector on demand. No other sector is fetched by this module. */
export class SectorLoader<T> {
  async load(descriptor: SectorDescriptor, signal: AbortSignal): Promise<T> {
    return fetchJson<T>(descriptor.url, signal);
  }
}
