import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { fireEvent, within } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SlowPeriod, TimestampGap } from '../../types/app-types';
import { createMockLeaflet } from '../test-helpers/mock-leaflet';
import { MiniMap } from './MiniMap';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_ROUTE: [number, number][] = [
  [51.5, -0.1],
  [51.55, -0.15],
  [51.6, -0.2],
];

function createFaffPeriod(overrides: Partial<SlowPeriod> = {}): SlowPeriod {
  return {
    startTime: new Date('2025-06-01T08:00:00Z'),
    endTime: new Date('2025-06-01T08:05:00Z'),
    recordCount: 10,
    startDistance: 1000,
    endDistance: 1050,
    gpsPoints: [
      [51.5, -0.1],
      [51.501, -0.101],
    ],
    ...overrides,
  };
}

function createGapPeriod(gapOverrides: Partial<TimestampGap> = {}): SlowPeriod {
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
      ...gapOverrides,
    },
  };
}

describe('MiniMap', () => {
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

  it('degrades gracefully and disables the full-route toggle when Leaflet CDN is unavailable', () => {
    vi.stubGlobal('L', undefined);

    act(() => {
      root.render(<MiniMap period={createFaffPeriod()} index={0} route={SAMPLE_ROUTE} />);
    });

    const toggle = within(container).getByRole('checkbox', { name: /show activity route on map/i });
    expect(toggle).toBeDisabled();
    expect(toggle).not.toBeChecked();
    expect(toggle).not.toHaveAttribute('data-role');
    expect(toggle).not.toHaveAttribute('data-mini-map-id');

    const mapWrapper = container.querySelector('.isolate');
    expect(mapWrapper).toBeInTheDocument();
    expect(mapWrapper?.textContent).toMatch(/map unavailable/i);
  });

  it('renders no-GPS messages and disables toggle when period has no GPS coordinates', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(<MiniMap period={createFaffPeriod({ gpsPoints: [] })} index={0} route={SAMPLE_ROUTE} />);
    });

    expect(rig.maps).toHaveLength(0);
    expect(within(container).getByRole('checkbox', { name: /show activity route on map/i })).toBeDisabled();
    expect(container.textContent).toContain('No GPS data for this period');

    act(() => {
      root.render(
        <MiniMap
          period={createGapPeriod({ startGpsPoint: null, endGpsPoint: null })}
          index={1}
          route={SAMPLE_ROUTE}
        />
      );
    });

    expect(rig.maps).toHaveLength(0);
    expect(within(container).getByRole('checkbox', { name: /show activity route on map/i })).toBeDisabled();
    expect(container.textContent).toContain('No GPS data available for this gap');
  });

  it('disables the full-route toggle when the activity route has fewer than 2 points', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(<MiniMap period={createFaffPeriod()} index={0} route={[[51.5, -0.1]]} />);
    });

    expect(rig.maps).toHaveLength(1);
    expect(within(container).getByRole('checkbox', { name: /show activity route on map/i })).toBeDisabled();
  });

  it('toggles the full activity route and directional chevrons via React state and L.layerGroup', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(<MiniMap period={createFaffPeriod()} index={0} route={SAMPLE_ROUTE} />);
    });

    const toggle = within(container).getByRole('checkbox', { name: /show activity route on map/i });
    expect(toggle).toBeEnabled();
    expect(toggle).not.toBeChecked();

    // Two layer groups: periodLayer and fullRouteLayer
    expect(rig.layerGroups).toHaveLength(2);
    const fullRouteLayer = rig.layerGroups[1];
    expect(fullRouteLayer.layers).toHaveLength(0);

    // Enable full-route overlay
    act(() => {
      fireEvent.click(toggle);
    });

    expect(toggle).toBeChecked();
    expect(rig.maps).toHaveLength(1);
    expect(fullRouteLayer.layers).toHaveLength(2); // polyline + decorator
    expect(rig.decorators).toHaveLength(1);
    const fullRouteLine = fullRouteLayer.layers[0];
    expect(fullRouteLine.kind).toBe('polyline');
    if (fullRouteLine.kind === 'polyline') {
      expect(fullRouteLine.points).toEqual(SAMPLE_ROUTE);
      expect(fullRouteLine.options).toMatchObject({
        color: 'red',
        weight: 3,
        opacity: 0.6,
        interactive: false,
        className: 'full-route-overlay',
      });
    }

    // Disable full-route overlay
    act(() => {
      fireEvent.click(toggle);
    });

    expect(toggle).not.toBeChecked();
    expect(fullRouteLayer.clearLayers).toHaveBeenCalled();
    expect(fullRouteLayer.layers).toHaveLength(0);
    expect(rig.maps).toHaveLength(1);
  });

  it('still plots the full-route polyline when polylineDecorator plugin is unavailable', () => {
    const rig = createMockLeaflet({ includeDecorator: false });
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(<MiniMap period={createFaffPeriod()} index={0} route={SAMPLE_ROUTE} />);
    });

    const toggle = within(container).getByRole('checkbox', { name: /show activity route on map/i });
    act(() => {
      fireEvent.click(toggle);
    });

    const fullRouteLayer = rig.layerGroups[1];
    expect(fullRouteLayer.layers).toHaveLength(1);
    expect(rig.decorators).toHaveLength(0);
  });

  it('adds and removes full-route chevrons with matching arrowHead styling without disturbing periodLayer', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(<MiniMap period={createFaffPeriod()} index={0} route={SAMPLE_ROUTE} />);
    });

    const periodLayer = rig.layerGroups[0];
    const fullRouteLayer = rig.layerGroups[1];
    expect(periodLayer.clearLayers).toHaveBeenCalledTimes(1);
    expect(periodLayer.layers).toHaveLength(3);

    const toggle = within(container).getByRole('checkbox', { name: /show activity route on map/i });

    act(() => {
      fireEvent.click(toggle);
    });

    expect(periodLayer.clearLayers).toHaveBeenCalledTimes(1);
    expect(periodLayer.layers).toHaveLength(3);
    expect(fullRouteLayer.layers).toHaveLength(2);
    expect(rig.arrowHeadCalls).toEqual([
      {
        pixelSize: 10,
        polygon: false,
        pathOptions: {
          color: 'red',
          weight: 3,
          opacity: 0.6,
        },
      },
    ]);

    // Update route while full-route overlay is active -> replaces without leaking old layers
    const updatedRoute: [number, number][] = [
      [52.0, -1.0],
      [52.1, -1.1],
    ];

    act(() => {
      root.render(<MiniMap period={createFaffPeriod()} index={0} route={updatedRoute} />);
    });

    expect(fullRouteLayer.layers).toHaveLength(2);
    const updatedLine = fullRouteLayer.layers[0];
    expect(updatedLine.kind).toBe('polyline');
    if (updatedLine.kind === 'polyline') {
      expect(updatedLine.points).toEqual(updatedRoute);
    }

    // Shrink route below 2 points -> disables and unchecks toggle, clears fullRouteLayer
    act(() => {
      root.render(<MiniMap period={createFaffPeriod()} index={0} route={[[52.0, -1.0]]} />);
    });

    expect(toggle).toBeDisabled();
    expect(toggle).not.toBeChecked();
    expect(fullRouteLayer.layers).toHaveLength(0);
  });

  it('plots single-point and dual-point recording gaps with expected labels, popups, and bounds', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    // Start-only gap
    act(() => {
      root.render(<MiniMap period={createGapPeriod({ endGpsPoint: null })} index={0} route={SAMPLE_ROUTE} />);
    });
    expect(rig.markers).toHaveLength(1);
    expect(rig.divIcons[0].options.html).toContain('Gap Start');
    expect(rig.markers[0].popup).toBe('Recording Gap 1 - Recording stopped here');
    expect(rig.maps[0].setView).toHaveBeenCalledWith([51.52, -0.12], 15);

    // End-only gap
    act(() => {
      root.render(<MiniMap period={createGapPeriod({ startGpsPoint: null })} index={1} route={SAMPLE_ROUTE} />);
    });
    const endOnlyMarker = rig.markers[rig.markers.length - 1];
    expect(rig.divIcons[rig.divIcons.length - 1].options.html).toContain('Gap End');
    expect(endOnlyMarker.popup).toBe('Recording Gap 2 - Recording resumed here');
    expect(rig.maps[0].setView).toHaveBeenCalledWith([51.53, -0.13], 15);

    // Dual-point gap
    act(() => {
      root.render(<MiniMap period={createGapPeriod()} index={2} route={SAMPLE_ROUTE} />);
    });
    const periodLayer = rig.layerGroups[0];
    expect(periodLayer.clearLayers).toHaveBeenCalledTimes(3);
    expect(periodLayer.layers).toHaveLength(3); // Stop marker, Resume marker, dashed polyline
    const [stopMarker, resumeMarker, gapPolyline] = periodLayer.layers;
    if (stopMarker.kind === 'marker') {
      expect(stopMarker.point).toEqual([51.52, -0.12]);
      expect(stopMarker.popup).toBe('Recording Gap 3 - Recording stopped');
    }
    if (resumeMarker.kind === 'marker') {
      expect(resumeMarker.point).toEqual([51.53, -0.13]);
      expect(resumeMarker.popup).toBe('Recording Gap 3 - Recording resumed');
    }
    if (gapPolyline.kind === 'polyline') {
      expect(gapPolyline.points).toEqual([
        [51.52, -0.12],
        [51.53, -0.13],
      ]);
      expect(gapPolyline.options).toMatchObject({
        color: '#dc3545',
        weight: 4,
        opacity: 0.7,
        dashArray: '10, 10',
      });
    }
    expect(rig.maps[0].fitBounds).toHaveBeenCalledWith(
      {
        points: [
          [51.52, -0.12],
          [51.53, -0.13],
        ],
      },
      { padding: [20, 20] }
    );
  });

  it('destroys and recreates the mini-map cleanly when period transitions between GPS and no-GPS', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(<MiniMap period={createFaffPeriod()} index={0} route={SAMPLE_ROUTE} />);
    });

    expect(rig.maps).toHaveLength(1);

    act(() => {
      root.render(<MiniMap period={createFaffPeriod({ gpsPoints: [] })} index={0} route={SAMPLE_ROUTE} />);
    });

    expect(rig.maps[0].off).toHaveBeenCalledTimes(1);
    expect(rig.maps[0].remove).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('No GPS data for this period');

    act(() => {
      root.render(<MiniMap period={createGapPeriod()} index={0} route={SAMPLE_ROUTE} />);
    });

    expect(rig.maps).toHaveLength(2);
    expect(rig.maps[1].removed).toBe(false);
  });

  it('uses custom checkboxId and renders toolbarContent alongside the full-route checkbox', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(
        <MiniMap
          period={createFaffPeriod()}
          index={4}
          route={SAMPLE_ROUTE}
          checkboxId="custom-route-checkbox"
          toolbarContent={<a href="https://example.com/map">External Link</a>}
        />
      );
    });

    expect(within(container).getByRole('checkbox', { name: /show activity route on map/i })).toHaveAttribute(
      'id',
      'custom-route-checkbox'
    );
    expect(within(container).getByRole('link', { name: 'External Link' })).toBeInTheDocument();
  });

  it('plots single-point and multi-point slow periods with expected markers and bounds', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    // Single-point slow period
    act(() => {
      root.render(
        <MiniMap
          period={createFaffPeriod({ gpsPoints: [[51.5, -0.1]] })}
          index={0}
          route={SAMPLE_ROUTE}
        />
      );
    });

    expect(rig.markers).toHaveLength(1);
    expect(rig.markers[0].popup).toBe('Slow period 1');
    expect(rig.maps[0].setView).toHaveBeenCalledWith([51.5, -0.1], 16);

    // Multi-point slow period
    act(() => {
      root.render(<MiniMap period={createFaffPeriod()} index={0} route={SAMPLE_ROUTE} />);
    });

    const periodLayer = rig.layerGroups[0];
    expect(periodLayer.layers).toHaveLength(3); // amber polyline + S + E
    expect(rig.divIcons.map(icon => icon.options.html)).toEqual([
      expect.stringContaining('>S<'),
      expect.stringContaining('>E<'),
    ]);
    expect(rig.maps[0].fitBounds).toHaveBeenCalled();
  });

  it('destroys the Leaflet mini-map cleanly on unmount', () => {
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);

    act(() => {
      root.render(<MiniMap period={createFaffPeriod()} index={0} route={SAMPLE_ROUTE} />);
    });

    expect(rig.maps).toHaveLength(1);
    expect(rig.maps[0].container).toBeInstanceOf(HTMLDivElement);

    act(() => {
      root.render(<div />);
    });

    expect(rig.maps[0].off).toHaveBeenCalledTimes(1);
    expect(rig.maps[0].remove).toHaveBeenCalledTimes(1);
  });
});
