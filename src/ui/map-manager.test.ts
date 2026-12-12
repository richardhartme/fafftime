import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  initializeCombinedMiniMaps,
  initializeMap,
  setCurrentSlowPeriods,
  updateMapOverlays,
} from './map-manager';
import { SEMICIRCLE_TO_DEGREES } from '../utils/gps-utils';
import type { FitData, SlowPeriod } from '../types/app-types';

const toSemicircle = (degrees: number): number => Math.round(degrees / SEMICIRCLE_TO_DEGREES);

describe('map-manager when Leaflet CDN is unavailable', () => {
  beforeEach(() => {
    vi.stubGlobal('L', undefined);
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('degrades gracefully in initializeMap without throwing ReferenceError', () => {
    document.body.innerHTML = `
      <section id="mapContainer" style="display: none;">
        <div id="activity-map"></div>
      </section>
    `;
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fitData: FitData = {
      recordMesgs: [
        {
          timestamp: new Date('2024-01-01T10:00:00Z'),
          positionLat: toSemicircle(51.5),
          positionLong: toSemicircle(-0.1),
        },
      ],
    };

    expect(() => initializeMap(fitData)).not.toThrow();
    expect(warnSpy).toHaveBeenCalled();

    const mapEl = document.getElementById('activity-map');
    expect(mapEl?.textContent).toMatch(/map unavailable/i);
  });

  it('degrades gracefully in updateMapOverlays without throwing', () => {
    const period: SlowPeriod = {
      startTime: new Date('2024-01-01T10:00:00Z'),
      endTime: new Date('2024-01-01T10:05:00Z'),
      recordCount: 5,
      startDistance: 0,
      endDistance: 10,
      gpsPoints: [[51.5, -0.1]],
    };

    setCurrentSlowPeriods([period]);
    expect(() => updateMapOverlays(true)).not.toThrow();
  });

  it('degrades gracefully in initializeCombinedMiniMaps and disables full-route toggle', () => {
    document.body.innerHTML = `
      <input type="checkbox" data-role="full-route-toggle" data-mini-map-id="miniMap0" />
      <div id="miniMap0"></div>
    `;
    const period: SlowPeriod = {
      startTime: new Date('2024-01-01T10:00:00Z'),
      endTime: new Date('2024-01-01T10:05:00Z'),
      recordCount: 5,
      startDistance: 0,
      endDistance: 10,
      gpsPoints: [[51.5, -0.1], [51.5001, -0.1001]],
    };

    expect(() => initializeCombinedMiniMaps([period], [[51.5, -0.1], [51.6, -0.2]])).not.toThrow();

    const toggle = document.querySelector<HTMLInputElement>('input[data-mini-map-id="miniMap0"]');
    expect(toggle?.disabled).toBe(true);

    const miniMapEl = document.getElementById('miniMap0');
    expect(miniMapEl?.textContent).toMatch(/map unavailable/i);
  });
});
