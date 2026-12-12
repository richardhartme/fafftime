import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { fireEvent, within } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalysisResult } from '../../types/analysis';
import { SPEED_THRESHOLD_TEXT } from '../../utils/constants';
import { generateCsvExport } from '../../utils/csv-export';
import {
  SlowPeriodSummary,
  calculateMovingStoppedBreakdown,
  formatActivityShare,
  formatRangeBreakdownCount,
} from './SlowPeriodSummary';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function readBlobAsText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

function createAnalysisResult(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  const startTime = new Date('2025-06-01T08:00:00Z');
  const endTime = new Date('2025-06-01T10:00:00Z');
  return {
    fitData: { recordMesgs: [], sessionMesgs: [] },
    fileName: 'ride.fit',
    timestampGaps: [],
    slowPeriods: [
      {
        startTime: new Date('2025-06-01T08:30:00Z'),
        endTime: new Date('2025-06-01T08:45:00Z'),
        recordCount: 15,
        startDistance: 10000,
        endDistance: 10020,
        gpsPoints: [[51.5, -0.1]],
      },
    ],
    activityRoute: [],
    startTime,
    endTime,
    movingTime: 6300,
    totalDistance: 50000,
    durationSeconds: 7200,
    stats: {
      slowCount: 1,
      gapCount: 0,
      totalDurationSeconds: 900,
      gapDurationSeconds: 0,
      rangeBreakdown: [
        {
          range: '10to30',
          label: '10–30 minutes',
          count: 1,
          slowCount: 1,
          gapCount: 0,
          totalDurationSeconds: 900,
        },
      ],
    },
    selectedRangeText: '10–30 minutes',
    ...overrides,
  };
}

describe('formatActivityShare', () => {
  it('returns null when activity duration is missing, zero, or negative', () => {
    expect(formatActivityShare(300, null)).toBeNull();
    expect(formatActivityShare(300, undefined)).toBeNull();
    expect(formatActivityShare(300, 0)).toBeNull();
    expect(formatActivityShare(300, -100)).toBeNull();
  });

  it('returns null when inputs are non-finite', () => {
    expect(formatActivityShare(Number.NaN, 1000)).toBeNull();
    expect(formatActivityShare(Number.POSITIVE_INFINITY, 1000)).toBeNull();
    expect(formatActivityShare(100, Number.NaN)).toBeNull();
    expect(formatActivityShare(100, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('formats whole percentages without decimal places', () => {
    expect(formatActivityShare(0, 3600)).toBe('0%');
    expect(formatActivityShare(360, 3600)).toBe('10%');
    expect(formatActivityShare(1800, 3600)).toBe('50%');
  });

  it('formats fractional percentages to one decimal place', () => {
    expect(formatActivityShare(900, 7200)).toBe('12.5%');
    expect(formatActivityShare(100, 300)).toBe('33.3%');
    expect(formatActivityShare(200, 300)).toBe('66.7%');
  });
});

describe('calculateMovingStoppedBreakdown', () => {
  it('calculates moving and stopped percentages for a normal activity', () => {
    const result = calculateMovingStoppedBreakdown(900, 7200);

    expect(result.movePercent).toBeCloseTo(87.5, 5);
    expect(result.movingPercentLabel).toBe(88);
    expect(result.stoppedPercentLabel).toBe(13);
  });

  it('clamps percentages when stopped time exceeds total duration or duration is missing', () => {
    expect(calculateMovingStoppedBreakdown(5000, 3600)).toEqual({
      movePercent: 0,
      movingPercentLabel: 0,
      stoppedPercentLabel: 100,
    });
    expect(calculateMovingStoppedBreakdown(500, null)).toEqual({
      movePercent: 0,
      movingPercentLabel: 0,
      stoppedPercentLabel: 100,
    });
  });
});

describe('formatRangeBreakdownCount', () => {
  it('formats slow-only, gap-only, and combined breakdown labels', () => {
    expect(formatRangeBreakdownCount(3, 0)).toBe('3 slow periods');
    expect(formatRangeBreakdownCount(0, 2)).toBe('2 gaps');
    expect(formatRangeBreakdownCount(2, 1)).toBe('2 slow + 1 gaps');
  });
});

describe('SlowPeriodSummary', () => {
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
    vi.restoreAllMocks();
  });

  it('renders empty state with status role, check icon, and omits Export CSV button', () => {
    act(() => {
      root.render(<SlowPeriodSummary analysisResult={createAnalysisResult({ slowPeriods: [] })} />);
    });

    const statusSection = within(container).getByRole('status');
    expect(statusSection).toHaveTextContent('No Faff Periods or Recording Gaps Detected');
    expect(statusSection).toHaveTextContent('Great job maintaining your pace and consistent recording!');
    expect(container.querySelector('.fa-check')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
    expect(within(container).queryByRole('button', { name: /export csv/i })).not.toBeInTheDocument();
  });

  it('renders summary stats, mixed range breakdown, moving/stopped bar, and FontAwesome icons', () => {
    const analysisResult = createAnalysisResult({
      slowPeriods: [
        ...createAnalysisResult().slowPeriods,
        {
          startTime: new Date('2025-06-01T09:00:00Z'),
          endTime: new Date('2025-06-01T09:06:00Z'),
          recordCount: 0,
          startDistance: 20000,
          endDistance: 20500,
          gpsPoints: [],
          isGap: true,
          gapDurationSeconds: 360,
        },
      ],
      stats: {
        slowCount: 1,
        gapCount: 1,
        totalDurationSeconds: 1260,
        gapDurationSeconds: 360,
        rangeBreakdown: [
          {
            range: '5to10',
            label: '5–10 minutes',
            count: 1,
            slowCount: 0,
            gapCount: 1,
            totalDurationSeconds: 360,
          },
          {
            range: '10to30',
            label: '10–30 minutes',
            count: 2,
            slowCount: 1,
            gapCount: 1,
            totalDurationSeconds: 1260,
          },
        ],
      },
    });

    act(() => {
      root.render(<SlowPeriodSummary analysisResult={analysisResult} />);
    });

    expect(
      within(container).getByRole('heading', { name: 'Faff Periods & Recording Gaps' })
    ).toBeInTheDocument();
    expect(container).toHaveTextContent('Found 2 period(s) totalling 21m 0s (17.5% of activity).');
    expect(container).toHaveTextContent(SPEED_THRESHOLD_TEXT);
    expect(container).toHaveTextContent('5%');
    expect(container.querySelector('[title="6m 0s"]')).toHaveTextContent('1');
    expect(container).toHaveTextContent('5–10 minutes');
    expect(container).toHaveTextContent('1 gaps · 6m 0s · 5%');
    expect(container).toHaveTextContent('10–30 minutes');
    expect(container).toHaveTextContent('1 slow + 1 gaps · 21m 0s · 17.5%');
    expect(container).toHaveTextContent('~83% moving, ~18% stopped');

    const ratioBar = container.querySelector('[style*="--move"]') as HTMLElement | null;
    expect(ratioBar).not.toBeNull();
    expect(ratioBar?.style.getPropertyValue('--move')).toBe('82.5%');

    expect(container.querySelector('.fa-stopwatch')).toBeInTheDocument();
    expect(container.querySelector('.fa-download')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
  });

  it('shows empty breakdown message when rangeBreakdown is empty', () => {
    const analysisResult = createAnalysisResult({
      stats: {
        slowCount: 1,
        gapCount: 0,
        totalDurationSeconds: 900,
        gapDurationSeconds: 0,
        rangeBreakdown: [],
      },
    });

    act(() => {
      root.render(<SlowPeriodSummary analysisResult={analysisResult} />);
    });

    expect(within(container).getByText('No thresholds selected')).toBeInTheDocument();
  });

  it('omits activity share parenthetical and uses em-dash fallback when durationSeconds is null', () => {
    act(() => {
      root.render(<SlowPeriodSummary analysisResult={createAnalysisResult({ durationSeconds: null })} />);
    });

    expect(container).not.toHaveTextContent('of activity');
    expect(container).toHaveTextContent('Found 1 period(s) totalling 15m 0s.');
    expect(container).toHaveTextContent('—');
  });

  it('triggers a CSV download with the derived filename and generated CSV content when Export CSV is clicked', async () => {
    const analysisResult = createAnalysisResult({ fileName: 'my.ultra.ride.fit' });
    let capturedBlob: Blob | null = null;
    let downloadedName = '';

    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj instanceof Blob ? obj : null;
        return 'blob:http://localhost/summary-export';
      });
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadedName = this.download;
      });

    act(() => {
      root.render(<SlowPeriodSummary analysisResult={analysisResult} />);
    });

    const exportButton = within(container).getByRole('button', { name: /export csv/i });

    act(() => {
      fireEvent.click(exportButton);
    });

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(downloadedName).toBe('my.ultra.ride_faff_export.csv');
    expect(capturedBlob).toBeInstanceOf(Blob);
    expect(await readBlobAsText(capturedBlob!)).toBe(generateCsvExport(analysisResult));
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/summary-export');
  });
});
