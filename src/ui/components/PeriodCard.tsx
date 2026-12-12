import type { ReactElement } from 'react';
import { SlowPeriod } from '../../types/app-types';
import { MapLinks, mapLinks } from '../../utils/map-links';
import { formatDuration, formatPeriodStart, formatTime, periodDurationSeconds } from '../../utils/time-utils';
import { Icon } from './Icon';

export type PeriodVariantKey = 'gap' | 'faff';

export interface PeriodVariantConfig {
  titlePrefix: string;
  titleIdPrefix: string;
  checkboxIdPrefix: string;
  iconName: string;
  sectionClassName: string;
  badgeClassName: string;
  headingClassName: string;
  mergedPillClassName: string;
  termClassName: string;
  descriptionClassName: string;
  durationNoteClassName: string;
  checkboxLabelClassName: string;
  checkboxClassName: string;
  linkSeparatorClassName: string;
  noGpsClassName: string;
  miniMapBorderClassName: string;
}

export const PERIOD_VARIANTS: Record<PeriodVariantKey, PeriodVariantConfig> = {
  gap: {
    titlePrefix: 'Recording Gap',
    titleIdPrefix: 'recording-gap',
    checkboxIdPrefix: 'show-route-gap',
    iconName: 'pause',
    sectionClassName: 'border-slate-200 bg-slate-50/80',
    badgeClassName: 'bg-slate-500/15 text-slate-700',
    headingClassName: 'text-slate-900',
    mergedPillClassName: 'bg-slate-500/15 text-slate-700',
    termClassName: 'text-slate-900',
    descriptionClassName: 'text-slate-700',
    durationNoteClassName: 'text-slate-500',
    checkboxLabelClassName: 'text-slate-700',
    checkboxClassName: 'border-slate-300',
    linkSeparatorClassName: 'text-slate-600/60',
    noGpsClassName: 'text-slate-600/70',
    miniMapBorderClassName: 'border-slate-200',
  },
  faff: {
    titlePrefix: 'Faff Period',
    titleIdPrefix: 'faff-period',
    checkboxIdPrefix: 'show-route',
    iconName: 'clock',
    sectionClassName: 'border-amber-200 bg-amber-50/80',
    badgeClassName: 'bg-amber-500/15 text-amber-700',
    headingClassName: 'text-amber-900',
    mergedPillClassName: 'bg-amber-500/15 text-amber-800',
    termClassName: 'text-amber-900',
    descriptionClassName: 'text-amber-900/90',
    durationNoteClassName: 'text-amber-800/75',
    checkboxLabelClassName: 'text-amber-900/90',
    checkboxClassName: 'border-amber-300',
    linkSeparatorClassName: 'text-amber-800/50',
    noGpsClassName: 'text-amber-900/60',
    miniMapBorderClassName: 'border-amber-200',
  },
};

export interface PeriodCardData {
  variantKey: PeriodVariantKey;
  variant: PeriodVariantConfig;
  periodNumber: number;
  miniMapId: string;
  titleId: string;
  checkboxId: string;
  title: string;
  mergedCount: number | null;
  timeRangeText: string;
  durationText: string;
  durationNote: string | null;
  distanceText: string;
  links: MapLinks | null;
}

interface PeriodCardProps {
  period: SlowPeriod;
  index: number;
}

export function PeriodCard({ period, index }: PeriodCardProps): ReactElement {
  const {
    variant,
    miniMapId,
    titleId,
    checkboxId,
    title,
    mergedCount,
    timeRangeText,
    durationText,
    durationNote,
    distanceText,
    links,
  } = buildPeriodCardData(period, index);

  return (
    <section
      className={`mt-4 rounded-2xl border p-5 shadow-sm ${variant.sectionClassName}`}
      aria-labelledby={titleId}
    >
      <header className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full ${variant.badgeClassName}`}
        >
          <Icon name={variant.iconName} spaced={false} className="text-sm" />
        </div>

        <div className="flex-1">
          <h3 id={titleId} className={`flex flex-wrap items-center gap-2 text-base font-semibold ${variant.headingClassName}`}>
            <span>{title}</span>
            {mergedCount !== null && (
              <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${variant.mergedPillClassName}`}>
                Merged ({mergedCount})
              </span>
            )}
          </h3>

          <dl className="mt-2 grid gap-1 text-sm">
            <div className="flex gap-2">
              <dt className={`font-semibold ${variant.termClassName}`}>Time:</dt>
              <dd className={variant.descriptionClassName}>{timeRangeText}</dd>
            </div>

            <div className="flex gap-2">
              <dt className={`font-semibold ${variant.termClassName}`}>Duration:</dt>
              <dd className={variant.descriptionClassName}>
                {durationText}
                {durationNote ? (
                  <>
                    {' '}
                    <span className={variant.durationNoteClassName}>{durationNote}</span>
                  </>
                ) : null}
              </dd>
            </div>

            <div className="flex gap-2">
              <dt className={`font-semibold ${variant.termClassName}`}>Distance:</dt>
              <dd className={variant.descriptionClassName}>{distanceText}</dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <label className={`inline-flex items-center gap-2 text-sm ${variant.checkboxLabelClassName}`} htmlFor={checkboxId}>
          <input
            id={checkboxId}
            type="checkbox"
            className={`h-4 w-4 rounded text-blue-600 shadow-sm focus:ring-blue-500 accent-blue-600 ${variant.checkboxClassName}`}
            data-role="full-route-toggle"
            data-mini-map-id={miniMapId}
          />
          Show activity route on map
        </label>

        {links ? (
          <nav className="flex items-center gap-4 text-sm">
            <a
              href={links.googleMaps}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
            >
              <Icon name="location-dot" spaced={false} className="text-sm" />
              Google Maps
            </a>
            <span className={variant.linkSeparatorClassName}>|</span>
            <a
              href={links.streetView}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
            >
              <Icon name="street-view" spaced={false} className="text-sm" />
              Street View
            </a>
          </nav>
        ) : (
          <span className={`text-sm ${variant.noGpsClassName}`}>No GPS data</span>
        )}
      </div>

      <div className="mt-4">
        <div
          id={miniMapId}
          className={`isolate h-[320px] w-full overflow-hidden rounded-2xl border bg-white ${variant.miniMapBorderClassName}`}
        ></div>
      </div>
    </section>
  );
}

export function buildPeriodCardData(period: SlowPeriod, index: number): PeriodCardData {
  const isGap = Boolean(period.isGap && period.gapData);
  const variantKey: PeriodVariantKey = isGap ? 'gap' : 'faff';
  const variant = PERIOD_VARIANTS[variantKey];
  const periodNumber = index + 1;
  const miniMapId = `miniMap${index}`;
  const durationSeconds = periodDurationSeconds(period);
  const startDistanceKm = (period.startDistance / 1000).toFixed(2);
  const endDistanceKm = (period.endDistance / 1000).toFixed(2);
  const locationCoords = isGap
    ? (period.gapData?.startGpsPoint ?? null)
    : (period.gpsPoints[0] ?? null);

  return {
    variantKey,
    variant,
    periodNumber,
    miniMapId,
    titleId: `${variant.titleIdPrefix}-${periodNumber}-title`,
    checkboxId: `${variant.checkboxIdPrefix}-${periodNumber}`,
    title: `${variant.titlePrefix} ${periodNumber}`,
    mergedCount: period.mergedCount && period.mergedCount > 1 ? period.mergedCount : null,
    timeRangeText: `${formatPeriodStart(period.startTime)} - ${formatTime(period.endTime)}`,
    durationText: formatDuration(durationSeconds),
    durationNote: formatDurationNote(period, isGap, durationSeconds),
    distanceText: isGap ? `${startDistanceKm} km → ${endDistanceKm} km` : `${startDistanceKm} km`,
    links: mapLinks(locationCoords),
  };
}

function formatDurationNote(period: SlowPeriod, isGap: boolean, durationSeconds: number): string | null {
  if (isGap) {
    if (typeof period.gapDurationSeconds === 'number' && period.gapDurationSeconds < durationSeconds) {
      return `(${formatDuration(period.gapDurationSeconds)} no data recorded)`;
    }
    return '(no data recorded)';
  }

  if (period.gapDurationSeconds) {
    return `(includes ${formatDuration(period.gapDurationSeconds)} recording gap)`;
  }

  return null;
}
