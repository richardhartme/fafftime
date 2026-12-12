import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { within } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisResult } from '../../types/analysis';
import type { SlowPeriod } from '../../types/app-types';
import { createMockLeaflet } from '../test-helpers/mock-leaflet';
import { SlowPeriodList } from './SlowPeriodList';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_ROUTE: [number, number][] = [
  [51.5, -0.1],
  [51.55, -0.15],
  [51.6, -0.2],
];

function createFaffPeriod(overrides: Partial<SlowPeriod> = {}): SlowPeriod {
  return {
    startTime: new Date('2025-06-01T08:30:00Z'),
    endTime: new Date('2025-06-01T08:40:00Z'),
    recordCount: 20,
    startDistance: 12340,
    endDistance: 12360,
    gpsPoints: [[51.5074, -0.1278]],
    ...overrides,
  };
}

function createGapPeriod(overrides: Partial<SlowPeriod> = {}): SlowPeriod {
  const startTime = new Date('2025-06-01T09:00:00Z');
  const endTime = new Date('2025-06-01T09:15:00Z');
  return {
    startTime,
    endTime,
    recordCount: 0,
    startDistance: 20500,
    endDistance: 21250,
    gpsPoints: [],
    isGap: true,
    gapDurationSeconds: 900,
    gapData: {
      startTime,
      endTime,
      gapDuration: 900000,
      gapDurationMinutes: 15,
      gapDurationHours: 0.25,
      startDistance: 20500,
      endDistance: 21250,
      startGpsPoint: [51.6, -0.2],
      endGpsPoint: [51.61, -0.21],
    },
    ...overrides,
  };
}

function createAnalysisResult(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    fitData: { recordMesgs: [], sessionMesgs: [] },
    fileName: 'ride.fit',
    timestampGaps: [],
    slowPeriods: [],
    activityRoute: SAMPLE_ROUTE,
    startTime: null,
    endTime: null,
    movingTime: null,
    totalDistance: null,
    durationSeconds: null,
    stats: {
      slowCount: 0,
      gapCount: 0,
      totalDurationSeconds: 0,
      gapDurationSeconds: 0,
      rangeBreakdown: [],
    },
    selectedRangeText: '',
    ...overrides,
  };
}

describe('SlowPeriodList', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    const rig = createMockLeaflet();
    vi.stubGlobal('L', rig.leaflet);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns null and renders nothing when slowPeriods is empty', () => {
    act(() => {
      root.render(<SlowPeriodList analysisResult={createAnalysisResult({ slowPeriods: [] })} />);
    });

    expect(container).toBeEmptyDOMElement();
  });

  it('renders mixed faff and recording gap cards in order with sequential numbering and distinct IDs', () => {
    const periods: SlowPeriod[] = [
      createFaffPeriod(),
      createGapPeriod(),
      createFaffPeriod({
        startTime: new Date('2025-06-01T10:00:00Z'),
        endTime: new Date('2025-06-01T10:08:00Z'),
        startDistance: 30000,
        endDistance: 30050,
      }),
    ];

    act(() => {
      root.render(<SlowPeriodList analysisResult={createAnalysisResult({ slowPeriods: periods })} />);
    });

    const headings = within(container).getAllByRole('heading', { level: 3 });
    expect(headings.map(h => h.textContent)).toEqual([
      'Faff Period 1',
      'Recording Gap 2',
      'Faff Period 3',
    ]);

    const checkboxes = within(container).getAllByRole('checkbox', { name: /show activity route on map/i });
    expect(checkboxes.map(cb => cb.id)).toEqual([
      'show-route-1',
      'show-route-gap-2',
      'show-route-3',
    ]);
    for (const checkbox of checkboxes) {
      expect(checkbox).toBeEnabled();
    }
  });

  it('passes activityRoute down to MiniMaps so toggles are disabled when the route has fewer than 2 points', () => {
    act(() => {
      root.render(
        <SlowPeriodList
          analysisResult={createAnalysisResult({
            activityRoute: [[51.5, -0.1]],
            slowPeriods: [createFaffPeriod(), createGapPeriod()],
          })}
        />
      );
    });

    const checkboxes = within(container).getAllByRole('checkbox', { name: /show activity route on map/i });
    expect(checkboxes).toHaveLength(2);
    for (const checkbox of checkboxes) {
      expect(checkbox).toBeDisabled();
    }
  });

  it('updates rendered cards when analysisResult.slowPeriods changes', () => {
    act(() => {
      root.render(
        <SlowPeriodList
          analysisResult={createAnalysisResult({
            slowPeriods: [createFaffPeriod(), createGapPeriod()],
          })}
        />
      );
    });

    expect(within(container).getAllByRole('heading', { level: 3 })).toHaveLength(2);

    act(() => {
      root.render(
        <SlowPeriodList
          analysisResult={createAnalysisResult({
            slowPeriods: [createGapPeriod()],
          })}
        />
      );
    });

    const headings = within(container).getAllByRole('heading', { level: 3 });
    expect(headings.map(h => h.textContent)).toEqual(['Recording Gap 1']);
  });
});
