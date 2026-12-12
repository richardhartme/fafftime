import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLeaflet } from './leaflet';

describe('getLeaflet', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns null when global L is undefined', () => {
    vi.stubGlobal('L', undefined);

    expect(getLeaflet()).toBeNull();
  });

  it('returns null when global L is missing the map factory', () => {
    vi.stubGlobal('L', {});

    expect(getLeaflet()).toBeNull();
  });

  it('returns global L when Leaflet is loaded', () => {
    const fakeLeaflet = { map: vi.fn() };
    vi.stubGlobal('L', fakeLeaflet);

    expect(getLeaflet()).toBe(fakeLeaflet);
  });
});
