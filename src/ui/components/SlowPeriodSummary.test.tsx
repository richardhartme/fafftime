import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AnalysisResult } from '../../types/analysis';
import {
  SlowPeriodSummary,
  calculateMovingStoppedBreakdown,
  formatActivityShare,
  formatRangeBreakdownCount,
} from './SlowPeriodSummary';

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
  it('renders empty state with FontAwesome check icon and no inline SVGs', () => {
    const html = renderToStaticMarkup(
      <SlowPeriodSummary analysisResult={createAnalysisResult({ slowPeriods: [] })} />
    );

    expect(html).toContain('No Faff Periods or Recording Gaps Detected');
    expect(html).toContain('fa-check');
    expect(html).not.toContain('<svg');
  });

  it('renders summary stats, activity share, and FontAwesome icons with no inline SVGs', () => {
    const html = renderToStaticMarkup(
      <SlowPeriodSummary analysisResult={createAnalysisResult()} />
    );

    expect(html).toContain('Faff Periods &amp; Recording Gaps');
    expect(html).toContain('12.5%');
    expect(html).toContain('of activity');
    expect(html).toContain('1 slow periods');
    expect(html).toContain('fa-stopwatch');
    expect(html).toContain('fa-download');
    expect(html).not.toContain('<svg');
  });

  it('omits activity share parenthetical and uses em-dash fallback when durationSeconds is null', () => {
    const html = renderToStaticMarkup(
      <SlowPeriodSummary analysisResult={createAnalysisResult({ durationSeconds: null })} />
    );

    expect(html).not.toContain('of activity');
    expect(html).toContain('—');
  });
});
