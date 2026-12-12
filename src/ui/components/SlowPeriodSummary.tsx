import type { CSSProperties, ReactElement } from 'react';
import { AnalysisResult } from '../../types/analysis';
import { SPEED_THRESHOLD_TEXT } from '../../utils/constants';
import { downloadCsv, generateCsvExport } from '../../utils/csv-export';
import { formatDuration } from '../../utils/time-utils';
import { Icon } from './Icon';

interface SlowPeriodSummaryProps {
  analysisResult: AnalysisResult;
}

export interface MovingStoppedBreakdown {
  movePercent: number;
  movingPercentLabel: number;
  stoppedPercentLabel: number;
}

export function SlowPeriodSummary({ analysisResult }: SlowPeriodSummaryProps): ReactElement {
  if (analysisResult.slowPeriods.length === 0) {
    return (
      <section
        className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50/80 p-5 shadow-sm"
        role="status"
      >
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-600">
          <Icon name="check" spaced={false} className="text-base" />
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
  const totalActivityShare = formatActivityShare(analysisResult.stats.totalDurationSeconds, activityDurationSeconds);
  const gapActivityShare = formatActivityShare(analysisResult.stats.gapDurationSeconds, activityDurationSeconds);
  const totalPeriodCount = analysisResult.slowPeriods.length;
  const totalDurationText = formatDuration(analysisResult.stats.totalDurationSeconds);
  const gapDurationText = formatDuration(analysisResult.stats.gapDurationSeconds);

  const { movePercent, movingPercentLabel, stoppedPercentLabel } = calculateMovingStoppedBreakdown(
    analysisResult.stats.totalDurationSeconds,
    activityDurationSeconds
  );
  const ratioStyle = {
    '--move': `${movePercent.toFixed(1)}%`,
  } as CSSProperties;

  function handleExportCsv(): void {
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
          <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-slate-500/15 text-slate-700">
            <Icon name="stopwatch" spaced={false} className="text-sm" />
          </div>
          <div>
            <h3 id="faff-summary-title" className="text-base font-semibold text-slate-900">
              Faff Periods &amp; Recording Gaps
            </h3>
            <p className="mt-1 text-sm text-slate-900/80">
              Found <span className="font-semibold">{totalPeriodCount}</span> period(s) totalling{' '}
              <span className="font-semibold">{totalDurationText}</span>
              {totalActivityShare ? (
                <>
                  {' '}
                  (<span className="font-medium">{totalActivityShare}</span> of activity).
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
          <Icon name="download" spaced={false} className="text-sm" />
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
              {gapActivityShare ?? '—'}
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
            const shareText = formatActivityShare(entry.totalDurationSeconds, activityDurationSeconds) ?? '—';
            const breakdownText = formatRangeBreakdownCount(entry.slowCount, entry.gapCount);
            return (
              <li key={entry.range} className="flex items-baseline justify-between gap-4">
                <span className="font-medium text-slate-900">{entry.label}</span>
                <span className="text-slate-900/80">
                  <strong>{breakdownText}</strong> · {totalDuration} · {shareText}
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

export function formatActivityShare(
  durationSeconds: number,
  activityDurationSeconds: number | null | undefined
): string | null {
  if (
    !Number.isFinite(durationSeconds) ||
    activityDurationSeconds == null ||
    !Number.isFinite(activityDurationSeconds) ||
    activityDurationSeconds <= 0
  ) {
    return null;
  }

  const percentage = Math.round((durationSeconds / activityDurationSeconds) * 1000) / 10;
  return Number.isInteger(percentage) ? `${percentage}%` : `${percentage.toFixed(1)}%`;
}

export function calculateMovingStoppedBreakdown(
  stoppedDurationSeconds: number,
  activityDurationSeconds: number | null | undefined
): MovingStoppedBreakdown {
  const totalDurationSeconds = activityDurationSeconds ?? 0;
  const movingDurationSeconds = Math.max(0, totalDurationSeconds - stoppedDurationSeconds);
  const moveFraction = totalDurationSeconds > 0 ? movingDurationSeconds / totalDurationSeconds : 0;
  const movePercent = Math.min(100, Math.max(0, moveFraction * 100));
  const stopPercent = Math.max(0, 100 - movePercent);

  return {
    movePercent,
    movingPercentLabel: Math.round(movePercent),
    stoppedPercentLabel: Math.round(stopPercent),
  };
}

export function formatRangeBreakdownCount(slowCount: number, gapCount: number): string {
  if (slowCount > 0 && gapCount > 0) {
    return `${slowCount} slow + ${gapCount} gaps`;
  }
  if (slowCount > 0) {
    return `${slowCount} slow periods`;
  }
  return `${gapCount} gaps`;
}
