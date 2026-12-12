import { describe, expect, it } from 'vitest';
import { createMockLeaflet } from './test-helpers/mock-leaflet';
import {
  addDirectionalChevrons,
  collectGapGpsPoints,
  hasGpsDataForPeriod,
  makeLabelMarker,
} from './map-helpers';
import type { SlowPeriod, TimestampGap } from '../types/app-types';

function createGap(overrides: Partial<TimestampGap> = {}): TimestampGap {
  const startTime = new Date('2025-06-01T09:00:00Z');
  const endTime = new Date('2025-06-01T09:10:00Z');
  return {
    startTime,
    endTime,
    gapDuration: 600000,
    gapDurationMinutes: 10,
    gapDurationHours: 1 / 6,
    startDistance: 1000,
    endDistance: 1200,
    startGpsPoint: [51.5, -0.1],
    endGpsPoint: [51.51, -0.11],
    ...overrides,
  };
}

function createPeriod(overrides: Partial<SlowPeriod> = {}): SlowPeriod {
  return {
    startTime: new Date('2025-06-01T08:00:00Z'),
    endTime: new Date('2025-06-01T08:05:00Z'),
    recordCount: 10,
    startDistance: 0,
    endDistance: 50,
    gpsPoints: [[51.5, -0.1]],
    ...overrides,
  };
}

describe('makeLabelMarker', () => {
  it('creates a marker with a divIcon and binds popup when provided', () => {
    const rig = createMockLeaflet();

    const marker = makeLabelMarker(rig.leaflet, [51.5, -0.1], {
      className: 'badge-class',
      label: 'Stop',
      iconSize: [40, 25],
      popup: 'Recording Gap 1 - Recording stopped',
    });

    expect(marker).toBe(rig.markers[0]);
    expect(rig.divIcons).toHaveLength(1);
    expect(rig.divIcons[0].options).toEqual({
      className: 'badge-class',
      html: '<div class="badge-class">Stop</div>',
      iconSize: [40, 25],
    });
    expect(rig.markers[0].point).toEqual([51.5, -0.1]);
    expect(rig.markers[0].popup).toBe('Recording Gap 1 - Recording stopped');
  });

  it('omits bindPopup when popup is not specified', () => {
    const rig = createMockLeaflet();

    makeLabelMarker(rig.leaflet, [51.6, -0.2], {
      className: 'start-class',
      label: 'S',
      iconSize: [20, 20],
    });

    expect(rig.markers[0].bindPopup).not.toHaveBeenCalled();
    expect(rig.markers[0].popup).toBeNull();
  });
});

describe('addDirectionalChevrons', () => {
  it('adds a polylineDecorator with arrowHead styling derived from the polyline options', () => {
    const rig = createMockLeaflet();
    const targetGroup = rig.leaflet.layerGroup();
    const line = rig.leaflet.polyline(
      [
        [51.5, -0.1],
        [51.6, -0.2],
      ],
      { color: 'red', weight: 4, opacity: 0.6 }
    );

    const decorator = addDirectionalChevrons(rig.leaflet, targetGroup, line);

    expect(decorator).toBe(rig.decorators[0]);
    expect(rig.decorators[0].addedTo).toBe(targetGroup);
    expect(rig.arrowHeadCalls).toEqual([
      {
        pixelSize: 12,
        polygon: false,
        pathOptions: {
          color: 'red',
          weight: 4,
          opacity: 0.6,
        },
      },
    ]);
  });

  it('returns null gracefully when polylineDecorator is unavailable', () => {
    const rig = createMockLeaflet({ includeDecorator: false });
    const targetGroup = rig.leaflet.layerGroup();
    const line = rig.leaflet.polyline(
      [
        [51.5, -0.1],
        [51.6, -0.2],
      ],
      { color: 'red', weight: 3 }
    );

    expect(addDirectionalChevrons(rig.leaflet, targetGroup, line)).toBeNull();
    expect(rig.decorators).toHaveLength(0);
  });
});

describe('collectGapGpsPoints and hasGpsDataForPeriod', () => {
  it('collects start and/or end GPS points from a gap', () => {
    expect(collectGapGpsPoints(createGap())).toEqual([
      [51.5, -0.1],
      [51.51, -0.11],
    ]);
    expect(collectGapGpsPoints(createGap({ endGpsPoint: null }))).toEqual([[51.5, -0.1]]);
    expect(collectGapGpsPoints(createGap({ startGpsPoint: null }))).toEqual([[51.51, -0.11]]);
    expect(collectGapGpsPoints(createGap({ startGpsPoint: null, endGpsPoint: null }))).toEqual([]);
  });

  it('detects GPS availability for slow periods and recording gaps', () => {
    expect(hasGpsDataForPeriod(createPeriod({ gpsPoints: [[51.5, -0.1]] }))).toBe(true);
    expect(hasGpsDataForPeriod(createPeriod({ gpsPoints: [] }))).toBe(false);
    expect(hasGpsDataForPeriod(createPeriod({ isGap: true, gpsPoints: [], gapData: createGap() }))).toBe(true);
    expect(
      hasGpsDataForPeriod(
        createPeriod({ isGap: true, gpsPoints: [], gapData: createGap({ startGpsPoint: null }) })
      )
    ).toBe(true);
    expect(
      hasGpsDataForPeriod(
        createPeriod({
          isGap: true,
          gpsPoints: [],
          gapData: createGap({ startGpsPoint: null, endGpsPoint: null }),
        })
      )
    ).toBe(false);
    expect(hasGpsDataForPeriod(createPeriod({ isGap: true, gpsPoints: [], gapData: undefined }))).toBe(false);
  });
});
