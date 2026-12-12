import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SlowPeriod } from '../../types/app-types';
import { PeriodCard, PERIOD_VARIANTS, buildPeriodCardData } from './PeriodCard';
import { SlowPeriodList } from './SlowPeriodList';
import { AnalysisResult } from '../../types/analysis';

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

describe('buildPeriodCardData', () => {
  it('derives faff variant data for a standard slow period', () => {
    const data = buildPeriodCardData(createFaffPeriod(), 0);

    expect(data.variantKey).toBe('faff');
    expect(data.variant).toBe(PERIOD_VARIANTS.faff);
    expect(data.periodNumber).toBe(1);
    expect(data.titleId).toBe('faff-period-1-title');
    expect(data.checkboxId).toBe('show-route-1');
    expect(data.title).toBe('Faff Period 1');
    expect(data.mergedCount).toBeNull();
    expect(data.durationText).toBe('10m 0s');
    expect(data.durationNote).toBeNull();
    expect(data.distanceText).toBe('12.34 km');
    expect(data.links).toEqual({
      googleMaps: 'https://www.google.com/maps?q=51.5074,-0.1278',
      streetView: 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.5074,-0.1278',
    });
  });

  it('derives merged count and recording gap note for a merged faff period', () => {
    const data = buildPeriodCardData(
      createFaffPeriod({ mergedCount: 3, gapDurationSeconds: 180 }),
      2
    );

    expect(data.periodNumber).toBe(3);
    expect(data.mergedCount).toBe(3);
    expect(data.durationNote).toBe('(includes 3m 0s recording gap)');
  });

  it('derives gap variant data with start-to-end distance and full no-data note', () => {
    const data = buildPeriodCardData(createGapPeriod(), 1);

    expect(data.variantKey).toBe('gap');
    expect(data.variant).toBe(PERIOD_VARIANTS.gap);
    expect(data.periodNumber).toBe(2);
    expect(data.titleId).toBe('recording-gap-2-title');
    expect(data.checkboxId).toBe('show-route-gap-2');
    expect(data.title).toBe('Recording Gap 2');
    expect(data.durationText).toBe('15m 0s');
    expect(data.durationNote).toBe('(no data recorded)');
    expect(data.distanceText).toBe('20.50 km → 21.25 km');
    expect(data.links).toEqual({
      googleMaps: 'https://www.google.com/maps?q=51.6,-0.2',
      streetView: 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.6,-0.2',
    });
  });

  it('shows partial gap duration note when a merged gap period includes non-gap duration', () => {
    const data = buildPeriodCardData(
      createGapPeriod({ gapDurationSeconds: 600, mergedCount: 2 }),
      0
    );

    expect(data.mergedCount).toBe(2);
    expect(data.durationNote).toBe('(10m 0s no data recorded)');
  });

  it('returns null links when GPS data is absent', () => {
    const faffNoGps = buildPeriodCardData(createFaffPeriod({ gpsPoints: [] }), 0);
    const gap = createGapPeriod();
    gap.gapData = { ...gap.gapData!, startGpsPoint: null };
    const gapNoGps = buildPeriodCardData(gap, 1);

    expect(faffNoGps.links).toBeNull();
    expect(gapNoGps.links).toBeNull();
  });
});

describe('PeriodCard', () => {
  it('renders faff card with MiniMap, React full-route toggle, links, and FontAwesome icons', () => {
    const html = renderToStaticMarkup(
      <PeriodCard
        period={createFaffPeriod()}
        index={0}
        activityRoute={[
          [51.5074, -0.1278],
          [51.51, -0.13],
        ]}
      />
    );

    expect(html).not.toContain('data-role="full-route-toggle"');
    expect(html).not.toContain('data-mini-map-id');
    expect(html).not.toContain('id="miniMap0"');
    expect(html).toContain('isolate');
    expect(html).toContain('id="faff-period-1-title"');
    expect(html).toContain('id="show-route-1"');
    expect(html).toContain('Show activity route on map');
    expect(html).toContain('Faff Period 1');
    expect(html).toContain('12.34 km');
    expect(html).toContain('border-amber-200');
    expect(html).toContain('fa-clock');
    expect(html).toContain('fa-location-dot');
    expect(html).toContain('fa-street-view');
    expect(html).toContain('Google Maps');
    expect(html).toContain('Street View');
    expect(html).not.toContain('<svg');
  });

  it('renders gap card with slate styling, pause icon, merged badge, and no-GPS fallback', () => {
    const gap = createGapPeriod({ mergedCount: 2, gapDurationSeconds: 600 });
    gap.gapData = { ...gap.gapData!, startGpsPoint: null };
    const html = renderToStaticMarkup(<PeriodCard period={gap} index={3} activityRoute={[]} />);

    expect(html).not.toContain('data-role="full-route-toggle"');
    expect(html).not.toContain('data-mini-map-id');
    expect(html).not.toContain('id="miniMap3"');
    expect(html).toContain('isolate');
    expect(html).toContain('id="recording-gap-4-title"');
    expect(html).toContain('id="show-route-gap-4"');
    expect(html).toContain('Recording Gap 4');
    expect(html).toContain('Merged (2)');
    expect(html).toContain('(10m 0s no data recorded)');
    expect(html).toContain('20.50 km → 21.25 km');
    expect(html).toContain('border-slate-200');
    expect(html).toContain('fa-pause');
    expect(html).toContain('No GPS data');
    expect(html).not.toContain('Google Maps');
    expect(html).not.toContain('<svg');
  });
});

describe('SlowPeriodList', () => {
  const baseResult: AnalysisResult = {
    fitData: { recordMesgs: [], sessionMesgs: [] },
    fileName: 'ride.fit',
    timestampGaps: [],
    slowPeriods: [],
    activityRoute: [],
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
  };

  it('renders nothing when there are no slow periods', () => {
    expect(renderToStaticMarkup(<SlowPeriodList analysisResult={baseResult} />)).toBe('');
  });

  it('renders a PeriodCard for each slow period in order', () => {
    const html = renderToStaticMarkup(
      <SlowPeriodList
        analysisResult={{
          ...baseResult,
          slowPeriods: [createFaffPeriod(), createGapPeriod()],
        }}
      />
    );

    expect(html).toContain('Faff Period 1');
    expect(html).toContain('Recording Gap 2');
    expect(html).toContain('id="show-route-1"');
    expect(html).toContain('id="show-route-gap-2"');
  });
});
