import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SlowPeriod } from '../../types/app-types';
import { createMockLeaflet } from '../test-helpers/mock-leaflet';
import { ActivityMap } from './ActivityMap';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function createFaffPeriod(overrides: Partial<SlowPeriod> = {}): SlowPeriod {
  return {
    startTime: new Date('2025-06-01T08:00:00Z'),
    endTime: new Date('2025-06-01T08:05:00Z'),
    recordCount: 12,
    startDistance: 1000,
    endDistance: 1050,
    gpsPoints: [
      [51.5, -0.1],
      [51.501, -0.101],
      [51.502, -0.102],
    ],
    ...overrides,
  };
}

function createGapPeriod(overrides: Partial<SlowPeriod> = {}): SlowPeriod {
  const startTime = new Date('2025-06-01T09:00:00Z');
  const endTime = new Date('2025-06-01T09:10:00Z');
  return {
    startTime,
    endTime,
    recordCount: 0,
    startDistance: 5000,
    endDistance: 5400,
    gpsPoints: [],
    isGap: true,
    gapDurationSeconds: 600,
    gapData: {
      startTime,
      endTime,
      gapDuration: 600000,
      gapDurationMinutes: 10,
      gapDurationHours: 1 / 6,
      startDistance: 5000,
      endDistance: 5400,
      startGpsPoint: [51.52, -0.12],
      endGpsPoint: [51.53, -0.13],
    },
    ...overrides,
  };
}

describe('ActivityMap', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('degrades gracefully without throwing when Leaflet CDN is unavailable', () => {
    vi.stubGlobal('L', undefined);

    act(() => {
      root.render(
        <ActivityMap
          activityRoute={[
            [51.5, -0.1],
            [51.6, -0.2],
          ]}
          slowPeriods={[]}
          showOverlays={true}
        />
      );
    });

    const mapEl = container.querySelector('#activity-map');
    expect(mapEl).toBeInTheDocument();
    expect(mapEl).toHaveClass('isolate');
    expect(mapEl?.textContent).toMatch(/map unavailable/i);
  });

  it('renders a no-GPS message and destroys any previous map when switching to a no-GPS file', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(
        <ActivityMap
          activityRoute={[
            [51.5, -0.1],
            [51.6, -0.2],
          ]}
          slowPeriods={[]}
          showOverlays={true}
        />
      );
    });

    expect(rig.maps).toHaveLength(1);

    act(() => {
      root.render(<ActivityMap activityRoute={[]} slowPeriods={[]} showOverlays={true} />);
    });

    expect(rig.maps[0].off).toHaveBeenCalledTimes(1);
    expect(rig.maps[0].remove).toHaveBeenCalledTimes(1);

    const mapEl = container.querySelector('#activity-map');
    expect(mapEl).toBeInTheDocument();
    expect(mapEl).toHaveClass('isolate');
    expect(mapEl?.textContent).toMatch(/no gps data/i);
  });

  it('initializes Leaflet on a ref container with tile layer, route polyline, Start/End markers, and fitBounds', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);
    const route: [number, number][] = [
      [51.5, -0.1],
      [51.55, -0.15],
      [51.6, -0.2],
    ];

    act(() => {
      root.render(<ActivityMap activityRoute={route} slowPeriods={[]} showOverlays={true} />);
    });

    expect(rig.maps).toHaveLength(1);
    expect(rig.maps[0].container).toBeInstanceOf(HTMLDivElement);
    expect(container.contains(rig.maps[0].container as HTMLElement)).toBe(true);
    expect(rig.tileLayers).toHaveLength(1);
    expect(rig.tileLayers[0].url).toContain('tile.openstreetmap.org');

    expect(rig.polylines).toHaveLength(1);
    expect(rig.polylines[0].points).toEqual(route);
    expect(rig.polylines[0].options).toMatchObject({ color: 'red', weight: 3 });

    expect(rig.markers).toHaveLength(2);
    expect(rig.markers[0].point).toEqual([51.5, -0.1]);
    expect(rig.markers[0].popup).toBe('Start');
    expect(rig.markers[1].point).toEqual([51.6, -0.2]);
    expect(rig.markers[1].popup).toBe('End');

    expect(rig.maps[0].fitBounds).toHaveBeenCalledWith(rig.polylines[0].bounds, { padding: [10, 10] });
  });

  it('omits the End marker when the activity route has only one GPS point', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(<ActivityMap activityRoute={[[51.5, -0.1]]} slowPeriods={[]} showOverlays={true} />);
    });

    expect(rig.markers).toHaveLength(1);
    expect(rig.markers[0].popup).toBe('Start');
  });

  it('manages gap and slow-period overlays via L.layerGroup and clearLayers without mutating layer.options', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);
    const route: [number, number][] = [
      [51.5, -0.1],
      [51.6, -0.2],
    ];
    const periods: SlowPeriod[] = [createFaffPeriod(), createGapPeriod()];

    act(() => {
      root.render(<ActivityMap activityRoute={route} slowPeriods={periods} showOverlays={true} />);
    });

    // Expect two layer groups: routeLayer and overlayLayer
    expect(rig.layerGroups).toHaveLength(2);
    const overlayGroup = rig.layerGroups[1];
    // Faff marker + faff polyline + gap marker + gap dashed line = 4 overlay layers
    expect(overlayGroup.layers).toHaveLength(4);

    // Ensure no legacy option-tagging mutations
    for (const layer of overlayGroup.layers) {
      if ('options' in layer && layer.options) {
        expect(layer.options.isSlowPeriodOverlay).toBeUndefined();
        expect(layer.options.isGapOverlay).toBeUndefined();
      }
    }

    // Verify popup text for faff & gap overlay markers
    const overlayMarkers = overlayGroup.layers.filter(layer => layer.kind === 'marker');
    expect(overlayMarkers).toHaveLength(2);
    expect(overlayMarkers[0].popup).toContain('Slow Period 1');
    expect(overlayMarkers[0].popup).toContain('Records: 12');
    expect(overlayMarkers[1].popup).toContain('Recording Gap 2');

    // Toggle overlays off -> clears overlayLayer without recreating map
    act(() => {
      root.render(<ActivityMap activityRoute={route} slowPeriods={periods} showOverlays={false} />);
    });

    expect(rig.maps).toHaveLength(1);
    expect(overlayGroup.clearLayers).toHaveBeenCalled();
    expect(overlayGroup.layers).toHaveLength(0);

    // Toggle overlays back on -> re-populates overlayLayer
    act(() => {
      root.render(<ActivityMap activityRoute={route} slowPeriods={periods} showOverlays={true} />);
    });

    expect(rig.maps).toHaveLength(1);
    expect(overlayGroup.layers).toHaveLength(4);
  });

  it('clears and updates the route layer when activityRoute changes while mounted', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(
        <ActivityMap
          activityRoute={[
            [51.5, -0.1],
            [51.6, -0.2],
          ]}
          slowPeriods={[]}
          showOverlays={false}
        />
      );
    });

    const routeGroup = rig.layerGroups[0];
    expect(routeGroup.layers).toHaveLength(3); // polyline + Start + End

    act(() => {
      root.render(
        <ActivityMap
          activityRoute={[
            [52.0, -1.0],
            [52.1, -1.1],
          ]}
          slowPeriods={[]}
          showOverlays={false}
        />
      );
    });

    expect(rig.maps).toHaveLength(1);
    expect(routeGroup.clearLayers).toHaveBeenCalledTimes(2);
    expect(routeGroup.layers).toHaveLength(3);
    const firstLayer = routeGroup.layers[0];
    expect(firstLayer.kind).toBe('polyline');
    if (firstLayer.kind === 'polyline') {
      expect(firstLayer.points).toEqual([
        [52.0, -1.0],
        [52.1, -1.1],
      ]);
    }
  });

  it('starts with an empty overlay layer when showOverlays is initially false and adds overlays when enabled', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);
    const route: [number, number][] = [
      [51.5, -0.1],
      [51.6, -0.2],
    ];
    const periods: SlowPeriod[] = [createFaffPeriod(), createGapPeriod()];

    act(() => {
      root.render(<ActivityMap activityRoute={route} slowPeriods={periods} showOverlays={false} />);
    });

    const overlayGroup = rig.layerGroups[1];
    expect(overlayGroup.layers).toHaveLength(0);

    act(() => {
      root.render(<ActivityMap activityRoute={route} slowPeriods={periods} showOverlays={true} />);
    });

    expect(rig.maps).toHaveLength(1);
    expect(overlayGroup.layers).toHaveLength(4);
  });

  it('replaces overlay layers without leaking or touching routeLayer when slowPeriods updates while mounted', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);
    const route: [number, number][] = [
      [51.5, -0.1],
      [51.6, -0.2],
    ];

    act(() => {
      root.render(
        <ActivityMap
          activityRoute={route}
          slowPeriods={[createFaffPeriod(), createGapPeriod()]}
          showOverlays={true}
        />
      );
    });

    const routeGroup = rig.layerGroups[0];
    const overlayGroup = rig.layerGroups[1];
    expect(routeGroup.clearLayers).toHaveBeenCalledTimes(1);
    expect(overlayGroup.layers).toHaveLength(4);

    // Filter changes to leave only a single gap period
    act(() => {
      root.render(
        <ActivityMap activityRoute={route} slowPeriods={[createGapPeriod()]} showOverlays={true} />
      );
    });

    expect(rig.maps).toHaveLength(1);
    expect(routeGroup.clearLayers).toHaveBeenCalledTimes(1);
    expect(overlayGroup.clearLayers).toHaveBeenCalledTimes(2);
    expect(overlayGroup.layers).toHaveLength(2); // 1 gap marker + 1 gap dashed polyline
    const marker = overlayGroup.layers.find(layer => layer.kind === 'marker');
    expect(marker?.kind === 'marker' && marker.popup).toContain('Recording Gap 1');
  });

  it('clears and updates both route and overlay layers without leaking when loading a new ride while mounted', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(
        <ActivityMap
          activityRoute={[
            [51.5, -0.1],
            [51.6, -0.2],
          ]}
          slowPeriods={[createFaffPeriod()]}
          showOverlays={true}
        />
      );
    });

    const routeGroup = rig.layerGroups[0];
    const overlayGroup = rig.layerGroups[1];
    expect(routeGroup.layers).toHaveLength(3);
    expect(overlayGroup.layers).toHaveLength(2);

    const newRoute: [number, number][] = [
      [53.0, -2.0],
      [53.1, -2.1],
    ];

    act(() => {
      root.render(
        <ActivityMap
          activityRoute={newRoute}
          slowPeriods={[createGapPeriod()]}
          showOverlays={true}
        />
      );
    });

    expect(rig.maps).toHaveLength(1);
    expect(routeGroup.clearLayers).toHaveBeenCalledTimes(2);
    expect(overlayGroup.clearLayers).toHaveBeenCalledTimes(2);
    expect(routeGroup.layers).toHaveLength(3);
    expect(overlayGroup.layers).toHaveLength(2);

    const routePolyline = routeGroup.layers[0];
    expect(routePolyline.kind).toBe('polyline');
    if (routePolyline.kind === 'polyline') {
      expect(routePolyline.points).toEqual(newRoute);
      expect(rig.maps[0].fitBounds).toHaveBeenLastCalledWith(routePolyline.bounds, { padding: [10, 10] });
    }
  });

  it('handles partial and missing GPS edge cases for slow period and recording gap overlays', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);
    const route: [number, number][] = [
      [51.5, -0.1],
      [51.6, -0.2],
    ];

    const startOnlyGap = createGapPeriod();
    startOnlyGap.gapData = { ...startOnlyGap.gapData!, endGpsPoint: null };

    const endOnlyGap = createGapPeriod();
    endOnlyGap.gapData = { ...endOnlyGap.gapData!, startGpsPoint: null };

    const gapWithoutData = createGapPeriod({ gapData: undefined });
    const singlePointFaff = createFaffPeriod({ gpsPoints: [[51.55, -0.15]] });
    const noGpsFaff = createFaffPeriod({ gpsPoints: [] });

    act(() => {
      root.render(
        <ActivityMap
          activityRoute={route}
          slowPeriods={[startOnlyGap, endOnlyGap, gapWithoutData, singlePointFaff, noGpsFaff]}
          showOverlays={true}
        />
      );
    });

    const overlayGroup = rig.layerGroups[1];
    // Only startOnlyGap (1 marker, no dashed line) and singlePointFaff (1 marker, no polyline) render
    expect(overlayGroup.layers).toHaveLength(2);
    expect(overlayGroup.layers.every(layer => layer.kind === 'marker')).toBe(true);

    const [gapMarker, faffMarker] = overlayGroup.layers;
    if (gapMarker.kind === 'marker') {
      expect(gapMarker.point).toEqual([51.52, -0.12]);
      expect(gapMarker.popup).toContain('Recording Gap 1');
    }
    if (faffMarker.kind === 'marker') {
      expect(faffMarker.point).toEqual([51.55, -0.15]);
      expect(faffMarker.popup).toContain('Slow Period 4');
    }
  });

  it('destroys the Leaflet map on unmount and mounts a new map on remount', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);
    const route: [number, number][] = [
      [51.5, -0.1],
      [51.6, -0.2],
    ];

    act(() => {
      root.render(<ActivityMap activityRoute={route} slowPeriods={[]} showOverlays={true} />);
    });

    expect(rig.maps).toHaveLength(1);
    const firstContainer = rig.maps[0].container;

    act(() => {
      root.render(<div />);
    });

    expect(rig.maps[0].off).toHaveBeenCalledTimes(1);
    expect(rig.maps[0].remove).toHaveBeenCalledTimes(1);

    act(() => {
      root.render(<ActivityMap activityRoute={route} slowPeriods={[]} showOverlays={true} />);
    });

    expect(rig.maps).toHaveLength(2);
    expect(rig.maps[1].container).not.toBe(firstContainer);
    expect(container.contains(rig.maps[1].container as HTMLElement)).toBe(true);
  });
});
