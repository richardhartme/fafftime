import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { within } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SlowPeriod } from '../../types/app-types';
import { createMockLeaflet } from '../test-helpers/mock-leaflet';
import { PeriodCard, PERIOD_VARIANTS, buildPeriodCardData } from './PeriodCard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_ROUTE: [number, number][] = [
  [51.5074, -0.1278],
  [51.51, -0.13],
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

  it('treats mergedCount of 1 as unmerged', () => {
    const data = buildPeriodCardData(createFaffPeriod({ mergedCount: 1 }), 0);

    expect(data.mergedCount).toBeNull();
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

  it('renders a standard faff card with amber styling, external map links, and enabled MiniMap toggle', () => {
    act(() => {
      root.render(<PeriodCard period={createFaffPeriod()} index={0} activityRoute={SAMPLE_ROUTE} />);
    });

    const section = container.querySelector('section');
    expect(section).toHaveAttribute('aria-labelledby', 'faff-period-1-title');
    expect(section).toHaveClass('border-amber-200');

    const heading = within(container).getByRole('heading', { name: 'Faff Period 1' });
    expect(heading).toHaveAttribute('id', 'faff-period-1-title');
    expect(container).not.toHaveTextContent('Merged (');
    expect(container).toHaveTextContent('10m 0s');
    expect(container).not.toHaveTextContent('recording gap');
    expect(container).toHaveTextContent('12.34 km');

    const toggle = within(container).getByRole('checkbox', { name: /show activity route on map/i });
    expect(toggle).toHaveAttribute('id', 'show-route-1');
    expect(toggle).toBeEnabled();
    expect(toggle).not.toHaveAttribute('data-role');
    expect(toggle).not.toHaveAttribute('data-mini-map-id');

    const mapNav = within(container).getByRole('navigation', { name: 'Faff Period 1 map links' });
    expect(mapNav).toBeInTheDocument();

    const mapsLink = within(mapNav).getByRole('link', { name: /google maps/i });
    expect(mapsLink).toHaveAttribute('href', 'https://www.google.com/maps?q=51.5074,-0.1278');
    expect(mapsLink).toHaveAttribute('target', '_blank');
    expect(mapsLink).toHaveAttribute('rel', 'noopener noreferrer');

    const streetViewLink = within(container).getByRole('link', { name: /street view/i });
    expect(streetViewLink).toHaveAttribute(
      'href',
      'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.5074,-0.1278'
    );
    expect(streetViewLink).toHaveAttribute('target', '_blank');
    expect(streetViewLink).toHaveAttribute('rel', 'noopener noreferrer');

    expect(container.querySelector('.isolate')).toBeInTheDocument();
    expect(container.querySelector('.fa-clock')).toBeInTheDocument();
    expect(container.querySelector('.fa-location-dot')).toBeInTheDocument();
    expect(container.querySelector('.fa-street-view')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
  });

  it('renders merged badge and included recording gap annotation on a merged faff card', () => {
    act(() => {
      root.render(
        <PeriodCard
          period={createFaffPeriod({ mergedCount: 3, gapDurationSeconds: 180 })}
          index={2}
          activityRoute={SAMPLE_ROUTE}
        />
      );
    });

    expect(within(container).getByText('Faff Period 3')).toBeInTheDocument();
    expect(within(container).getByText('Merged (3)')).toBeInTheDocument();
    expect(within(container).getByText('(includes 3m 0s recording gap)')).toBeInTheDocument();
  });

  it('omits map links and disables route toggle when a faff period has no GPS data', () => {
    act(() => {
      root.render(
        <PeriodCard
          period={createFaffPeriod({ gpsPoints: [] })}
          index={0}
          activityRoute={SAMPLE_ROUTE}
        />
      );
    });

    expect(within(container).queryByRole('link', { name: /google maps/i })).not.toBeInTheDocument();
    expect(within(container).queryByRole('link', { name: /street view/i })).not.toBeInTheDocument();
    expect(within(container).getByText('No GPS data')).toBeInTheDocument();
    expect(within(container).getByRole('checkbox', { name: /show activity route on map/i })).toBeDisabled();
  });

  it('renders a standard recording gap card with slate styling, full no-data note, and GPS links', () => {
    act(() => {
      root.render(<PeriodCard period={createGapPeriod()} index={1} activityRoute={SAMPLE_ROUTE} />);
    });

    const section = container.querySelector('section');
    expect(section).toHaveAttribute('aria-labelledby', 'recording-gap-2-title');
    expect(section).toHaveClass('border-slate-200');

    expect(within(container).getByRole('heading', { name: 'Recording Gap 2' })).toBeInTheDocument();
    expect(container).toHaveTextContent('15m 0s');
    expect(within(container).getByText('(no data recorded)')).toBeInTheDocument();
    expect(container).toHaveTextContent('20.50 km → 21.25 km');
    expect(container.querySelector('.fa-pause')).toBeInTheDocument();

    const mapNav = within(container).getByRole('navigation', { name: 'Recording Gap 2 map links' });
    expect(mapNav).toBeInTheDocument();

    const mapsLink = within(mapNav).getByRole('link', { name: /google maps/i });
    expect(mapsLink).toHaveAttribute('href', 'https://www.google.com/maps?q=51.6,-0.2');
    expect(within(container).getByRole('link', { name: /street view/i })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.6,-0.2'
    );
  });

  it('renders merged badge, partial gap duration note, and omits links when gap startGpsPoint is missing', () => {
    const gap = createGapPeriod({ mergedCount: 2, gapDurationSeconds: 600 });
    gap.gapData = { ...gap.gapData!, startGpsPoint: null };

    act(() => {
      root.render(<PeriodCard period={gap} index={3} activityRoute={[]} />);
    });

    const heading = within(container).getByRole('heading', { name: /recording gap 4/i });
    expect(heading).toHaveAttribute('id', 'recording-gap-4-title');
    expect(within(container).getByText('Merged (2)')).toBeInTheDocument();
    expect(within(container).getByText('(10m 0s no data recorded)')).toBeInTheDocument();
    expect(within(container).getByRole('checkbox', { name: /show activity route on map/i })).toHaveAttribute(
      'id',
      'show-route-gap-4'
    );
    expect(within(container).getByText('No GPS data')).toBeInTheDocument();
    expect(within(container).queryByRole('link', { name: /google maps/i })).not.toBeInTheDocument();
    expect(within(container).queryByRole('link', { name: /street view/i })).not.toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
  });
});
