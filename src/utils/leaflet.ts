export type LeafletNamespace = typeof import('leaflet');

/**
 * Safely returns the CDN-loaded global Leaflet namespace, or null if the
 * script failed to load (e.g. offline, blocked, or failed SRI check).
 */
export function getLeaflet(): LeafletNamespace | null {
  const candidate = (globalThis as { L?: Partial<LeafletNamespace> }).L;
  if (!candidate || typeof candidate.map !== 'function') {
    return null;
  }
  return candidate as LeafletNamespace;
}
