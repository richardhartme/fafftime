import {CSSProperties} from 'react';
import {AnalysisResult} from '../../types/analysis';
import {SlowPeriod} from '../../types/app-types';
import {formatDuration, formatPeriodStart, formatTime, periodDurationSeconds} from '../../utils/time-utils';
import {mapLinks} from '../../utils/map-links';
import {SPEED_THRESHOLD_TEXT} from '../../utils/constants';
import {generateCsvExport, downloadCsv} from '../../utils/csv-export';

function formatPeriodTimes(period: SlowPeriod): { startText: string; endText: string } {
  return {startText: formatPeriodStart(period.startTime), endText: formatTime(period.endTime)};
}

function formatActivityShare(durationSeconds: number, activityDurationSeconds: number | null | undefined): string {
  if (!activityDurationSeconds || activityDurationSeconds <= 0) {
    return '—';
  }

  const percentage = Math.round((durationSeconds / activityDurationSeconds) * 1000) / 10;
  if (Number.isNaN(percentage)) {
    return '—';
  }

  const isWholeNumber = Number.isInteger(percentage);
  const percentageText = isWholeNumber ? `${percentage}%` : `${percentage.toFixed(1)}%`;
  return `${percentageText}`;
}

interface SlowPeriodSummaryProps {
  analysisResult: AnalysisResult;
}

interface SlowPeriodListProps {
  analysisResult: AnalysisResult;
}

export function SlowPeriodSummary({analysisResult}: SlowPeriodSummaryProps): JSX.Element {
  if (analysisResult.slowPeriods.length === 0) {
    return (
      <section
        className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50/80 p-5 shadow-sm"
        role="status"
      >
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-600">
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M10 15.172 5.828 11l-1.414 1.414L10 18l10-10-1.414-1.414z" />
          </svg>
        </div>

        <div>
          <h3 className="text-base font-semibold text-sky-900">
            No Faff Periods or Recording Gaps Detected
          </h3>
          <p className="mt-2 text-sm font-medium text-sky-900">
            Great job maintaining your pace and consistent recording!
          </p>
        </div>
      </section>
    );
  }

  const activityDurationSeconds = analysisResult.durationSeconds ?? null;
  const gapPercentageText = formatActivityShare(analysisResult.stats.gapDurationSeconds, activityDurationSeconds);
  const totalPercentageText = formatActivityShare(analysisResult.stats.totalDurationSeconds, activityDurationSeconds);
  const totalPercentageValue = totalPercentageText !== '—'
    ? totalPercentageText
    : null;
  const gapPercentageValue = gapPercentageText !== '—' ? gapPercentageText : null;
  const totalPeriodCount = analysisResult.slowPeriods.length;
  const totalDurationText = formatDuration(analysisResult.stats.totalDurationSeconds);
  const gapDurationText = formatDuration(analysisResult.stats.gapDurationSeconds);

  const totalDurationSeconds = activityDurationSeconds ?? 0;
  const movingDurationSeconds = Math.max(0, totalDurationSeconds - analysisResult.stats.totalDurationSeconds);
  const moveFraction = totalDurationSeconds > 0 ? movingDurationSeconds / totalDurationSeconds : 0;
  const movePercent = Math.min(100, Math.max(0, moveFraction * 100));
  const stopPercent = Math.max(0, 100 - movePercent);
  const ratioStyle = {
    '--move': `${movePercent.toFixed(1)}%`,
  } as CSSProperties;
  const movingPercentLabel = Math.round(movePercent);
  const stoppedPercentLabel = Math.round(stopPercent);

  function handleExportCsv() {
    const csv = generateCsvExport(analysisResult);
    const baseName = analysisResult.fileName.replace(/\.[^.]+$/, '');
    downloadCsv(`${baseName}_faff_export.csv`, csv);
  }

  return (
    <section
      className="rounded-2xl border border-slate-200 bg-slate-50/80 p-5 shadow-sm"
      aria-labelledby="faff-summary-title"
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-full bg-slate-500/15 p-1.5 text-slate-700">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M9 2a1 1 0 0 0 0 2h1v1.1a8 8 0 1 0 4 0V4h1a1 1 0 1 0 0-2H9Zm3 5a6 6 0 1 1-6 6 6 6 0 0 1 6-6Zm-.5 1.5a.5.5 0 0 0-.5.5v3.88l-1.44 1.44a.5.5 0 0 0 .7.7l1.5-1.5a.5.5 0 0 0 .14-.35V9a.5.5 0 0 0-.5-.5Z" />
            </svg>
          </div>
          <div>
            <h3 id="faff-summary-title" className="text-base font-semibold text-slate-900">
              Faff Periods &amp; Recording Gaps
            </h3>
          <p className="mt-1 text-sm text-slate-900/80">
            Found <span className="font-semibold">{totalPeriodCount}</span> period(s) totalling{' '}
            <span className="font-semibold">{totalDurationText}</span>
            {totalPercentageValue ? (
              <>
                {' '}
                (<span className="font-medium">{totalPercentageValue}</span> of activity).
              </>
            ) : (
              <>.</>
            )}
          </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 16.5 7 11.5l1.4-1.45 2.6 2.6V4h2v8.65l2.6-2.6L17 11.5ZM6 20q-.825 0-1.412-.587T4 18v-3h2v3h12v-3h2v3q0 .825-.587 1.413T18 20Z" />
          </svg>
          Export CSV
        </button>
      </header>

      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white/70 px-3 py-2">
          <dt className="text-slate-800">Faff periods</dt>
          <dd className="flex items-center gap-2">
            <span className="rounded-md bg-slate-500/15 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {SPEED_THRESHOLD_TEXT}
            </span>
            <span className="font-semibold text-slate-900">
              {analysisResult.stats.slowCount}
            </span>
          </dd>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white/70 px-3 py-2">
          <dt className="text-slate-800">Recording gaps</dt>
          <dd className="flex items-center gap-2">
            <span className="rounded-md bg-slate-500/15 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {gapPercentageValue ?? '—'}
            </span>
            <span className="font-semibold text-slate-900" title={gapDurationText}>
              {analysisResult.stats.gapCount}
            </span>
          </dd>
        </div>
      </dl>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white/70 p-3">
        <ul className="space-y-2 text-sm">
          {analysisResult.stats.rangeBreakdown.length === 0 && (
            <li className="text-slate-900/80">No thresholds selected</li>
          )}
          {analysisResult.stats.rangeBreakdown.map(entry => {
            const totalDuration = formatDuration(entry.totalDurationSeconds);
            const percentageText = formatActivityShare(entry.totalDurationSeconds, activityDurationSeconds);
            const breakdownText = entry.slowCount > 0 && entry.gapCount > 0
              ? `${entry.slowCount} slow + ${entry.gapCount} gaps`
              : entry.slowCount > 0
                ? `${entry.slowCount} slow periods`
                : `${entry.gapCount} gaps`;
            return (
              <li key={entry.range} className="flex items-baseline justify-between gap-4">
                <span className="font-medium text-slate-900">{entry.label}</span>
                <span className="text-slate-900/80">
                  <strong>{breakdownText}</strong> · {totalDuration} · {percentageText}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="my-2 flex items-center justify-between text-xs text-slate-600">
          <span>Moving</span>
          <span>Stopped</span>
        </div>
        <div
          className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200"
          style={ratioStyle}
        >
          <div className="h-full w-[var(--move)] rounded-full bg-blue-500" />
        </div>
        <p className="mt-1 text-xs text-slate-600">
          ~{movingPercentLabel}% moving, ~{stoppedPercentLabel}% stopped
        </p>
      </div>
    </section>
  );
}

export function SlowPeriodList({analysisResult}: SlowPeriodListProps): JSX.Element | null {
  if (analysisResult.slowPeriods.length === 0) {
    return null;
  }

  return (
    <div>
      {analysisResult.slowPeriods.map((period, index) => {
        const {startText, endText} = formatPeriodTimes(period);
        const durationSeconds = periodDurationSeconds(period);
        const durationText = formatDuration(durationSeconds);
        const startDistanceKm = (period.startDistance / 1000).toFixed(2);
        const miniMapId = `miniMap${index}`;

        if (period.isGap && period.gapData) {
          const endDistanceKm = (period.endDistance / 1000).toFixed(2);
          const gapNumber = index + 1;
          const titleId = `recording-gap-${gapNumber}-title`;
          const checkboxId = `show-route-gap-${gapNumber}`;
          const locationCoords = period.gapData.startGpsPoint ?? null;
          const links = mapLinks(locationCoords);
          const googleMapsHref = links?.googleMaps ?? null;
          const streetViewHref = links?.streetView ?? null;

          return (
            <section
              key={miniMapId}
              className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-5 shadow-sm"
              aria-labelledby={titleId}
            >
              <header className="flex items-start gap-3">
                <div className="mt-0.5 rounded-full bg-slate-500/15 p-1.5 text-slate-700">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M8 5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H8Zm7 0a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-1Z" />
                  </svg>
                </div>

                <div className="flex-1">
                  <h3 id={titleId} className="flex flex-wrap items-center gap-2 text-base font-semibold text-slate-900">
                    <span>Recording Gap {gapNumber}</span>
                    {period.mergedCount && period.mergedCount > 1 && (
                      <span className="rounded-md bg-slate-500/15 px-2 py-0.5 text-xs font-medium text-slate-700">
                        Merged ({period.mergedCount})
                      </span>
                    )}
                  </h3>

                  <dl className="mt-2 grid gap-1 text-sm">
                    <div className="flex gap-2">
                      <dt className="font-semibold text-slate-900">Time:</dt>
                      <dd className="text-slate-700">{startText} - {endText}</dd>
                    </div>

                    <div className="flex gap-2">
                      <dt className="font-semibold text-slate-900">Duration:</dt>
                      <dd className="text-slate-700">
                        {durationText}{' '}
                        <span className="text-slate-500">
                          {typeof period.gapDurationSeconds === 'number' && period.gapDurationSeconds < durationSeconds
                            ? `(${formatDuration(period.gapDurationSeconds)} no data recorded)`
                            : '(no data recorded)'}
                        </span>
                      </dd>
                    </div>

                    <div className="flex gap-2">
                      <dt className="font-semibold text-slate-900">Distance:</dt>
                      <dd className="text-slate-700">
                        {startDistanceKm} km → {endDistanceKm} km
                      </dd>
                    </div>
                  </dl>
                </div>
              </header>

              <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700" htmlFor={checkboxId}>
                  <input
                    id={checkboxId}
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 shadow-sm focus:ring-blue-500 accent-blue-600"
                    data-role="full-route-toggle"
                    data-mini-map-id={miniMapId}
                  />
                  Show activity route on map
                </label>

                {locationCoords ? (
                  <nav className="flex items-center gap-4 text-sm">
                    <a
                      href={googleMapsHref ?? '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z" />
                      </svg>
                      Google Maps
                    </a>
                    <span className="text-slate-600/60">|</span>
                    <a
                      href={streetViewHref ?? '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M12 12a3.5 3.5 0 1 0-3.5-3.5A3.5 3.5 0 0 0 12 12Zm0 2c-3 0-6 1.5-6 3.5V20h12v-2.5C18 15.5 15 14 12 14Z" />
                      </svg>
                      Street View
                    </a>
                  </nav>
                ) : (
                  <span className="text-sm text-slate-600/70">No GPS data</span>
                )}
              </div>

              <div className="mt-4">
                <div
                  id={miniMapId}
                  className="isolate h-[320px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-white"
                ></div>
              </div>
            </section>
          );
        }

        const faffNumber = index + 1;
        const titleId = `faff-period-${faffNumber}-title`;
        const checkboxId = `show-route-${faffNumber}`;
        const hasLocation = Boolean(period.gpsPoints[0]);
        const locationCoords = hasLocation ? period.gpsPoints[0] : null;
        const links = mapLinks(locationCoords);
        const googleMapsHref = links?.googleMaps ?? null;
        const streetViewHref = links?.streetView ?? null;

        return (
          <section
            key={miniMapId}
            className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-5 shadow-sm"
            aria-labelledby={titleId}
          >
            <header className="flex items-start gap-3">
              <div className="mt-0.5 rounded-full bg-amber-500/15 p-1.5 text-amber-700">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2a10 10 0 1 0 .001 20.001A10 10 0 0 0 12 2Zm.75 5.5a.75.75 0 0 0-1.5 0v5.2l-3 1.74a.75.75 0 0 0 .75 1.3l3.38-1.96a.75.75 0 0 0 .37-.65V7.5Z" />
                </svg>
              </div>
              <div className="flex-1">
                <h3 id={titleId} className="flex flex-wrap items-center gap-2 text-base font-semibold text-amber-900">
                  <span>Faff Period {faffNumber}</span>
                  {period.mergedCount && period.mergedCount > 1 && (
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-800">
                      Merged ({period.mergedCount})
                    </span>
                  )}
                </h3>
                <dl className="mt-2 grid gap-1 text-sm">
                  <div className="flex gap-2">
                    <dt className="font-semibold text-amber-900">Time:</dt>
                    <dd className="text-amber-900/90">
                      {startText} - {endText}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="font-semibold text-amber-900">Duration:</dt>
                    <dd className="text-amber-900/90">
                      {durationText}
                      {period.gapDurationSeconds ? (
                        <>
                          {' '}
                          <span className="text-amber-800/75">
                            (includes {formatDuration(period.gapDurationSeconds)} recording gap)
                          </span>
                        </>
                      ) : null}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="font-semibold text-amber-900">Distance:</dt>
                    <dd className="text-amber-900/90">{startDistanceKm} km</dd>
                  </div>
                </dl>
              </div>
            </header>

            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
              <label className="inline-flex items-center gap-2 text-sm text-amber-900/90" htmlFor={checkboxId}>
                <input
                  id={checkboxId}
                  type="checkbox"
                  className="h-4 w-4 rounded border-amber-300 text-blue-600 shadow-sm focus:ring-blue-500 accent-blue-600"
                  data-role="full-route-toggle"
                  data-mini-map-id={miniMapId}
                />
                Show activity route on map
              </label>

              {hasLocation ? (
                <nav className="flex items-center gap-4 text-sm">
                  <a
                    href={googleMapsHref ?? '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z" />
                    </svg>
                    Google Maps
                  </a>
                  <span className="text-amber-800/50">|</span>
                  <a
                    href={streetViewHref ?? '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12 12a3.5 3.5 0 1 0-3.5-3.5A3.5 3.5 0 0 0 12 12Zm0 2c-3 0-6 1.5-6 3.5V20h12v-2.5C18 15.5 15 14 12 14Z" />
                    </svg>
                    Street View
                  </a>
                </nav>
              ) : (
                <span className="text-sm text-amber-900/60">No GPS data</span>
              )}
            </div>

            <div className="mt-4">
              <div
                id={miniMapId}
                className="isolate h-[320px] w-full overflow-hidden rounded-2xl border border-amber-200 bg-white"
              ></div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
