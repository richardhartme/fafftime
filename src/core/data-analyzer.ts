// =============================================================================
// DATA ANALYSIS FUNCTIONS (CORE BUSINESS LOGIC)
// =============================================================================

import { FitRecord, TimestampGap, SlowPeriod, TimeRange } from '../types/app-types';
import {
  SPEED_THRESHOLD,
  DEFAULT_GAP_THRESHOLD_MS,
  DEFAULT_SELECTED_RANGES,
  MAX_MERGE_ROUTE_DISTANCE_METERS,
} from '../utils/constants';
import { convertGpsCoordinates, haversineDistanceMeters, toGpsPoint } from '../utils/gps-utils';
import { matchesTimeRange, periodDurationSeconds } from '../utils/time-utils';

/**
 * Finds slow periods and recording gaps from FIT file records that match the selected time ranges.
 * This function combines two types of "faff time":
 * 1. Slow periods: Consecutive sequences where speed < SPEED_THRESHOLD (rider is moving slowly or stopped)
 * 2. Recording gaps: Periods where no data was recorded (device off/paused) for longer than the gap threshold
 *
 * When `mergeDistanceMeters > 0`, detected slow periods and recording gaps whose GPS positions fall
 * within that distance (including bridging across a single GPS-glitched period) are merged before
 * filtering to `selectedRanges`.
 *
 * Pass `timestampGaps` when the caller has already run `findTimestampGaps` with the same records and
 * threshold, to avoid scanning the records twice.
 *
 * @returns Both kinds of period, sorted chronologically
 */
export function findSlowPeriodsWithRanges(
  records: FitRecord[],
  selectedRanges: TimeRange[],
  gapThreshold: number = DEFAULT_GAP_THRESHOLD_MS,
  timestampGaps: TimestampGap[] = findTimestampGaps(records, gapThreshold),
  mergeDistanceMeters: number = 0
): SlowPeriod[] {
  if (selectedRanges.length === 0) return [];

  if (mergeDistanceMeters <= 0) {
    const slowPeriods = findSpeedBasedSlowPeriods(records, selectedRanges, gapThreshold);
    const gapPeriods = findMatchingRecordingGaps(timestampGaps, selectedRanges);
    return [...slowPeriods, ...gapPeriods].sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
  }

  const slowPeriods = findSpeedBasedSlowPeriods(records, DEFAULT_SELECTED_RANGES, gapThreshold);
  const gapPeriods = findMatchingRecordingGaps(timestampGaps, DEFAULT_SELECTED_RANGES);
  const combined = [...slowPeriods, ...gapPeriods].sort(
    (a, b) => a.startTime.getTime() - b.startTime.getTime()
  );

  return mergeNearbyPeriods(combined, mergeDistanceMeters).filter(period => {
    const durationMs = period.endTime.getTime() - period.startTime.getTime();
    return selectedRanges.some(range => matchesTimeRange(range, durationMs));
  });
}

/**
 * Merges consecutive chronologically sorted periods that occur within `mergeDistanceMeters` of each other.
 * Uses a 1-step lookahead to bridge across an isolated period with a glitched/drifted GPS position,
 * while guarding against merging distinct stops on loop rides via a maximum route-distance check.
 */
export function mergeNearbyPeriods(periods: SlowPeriod[], mergeDistanceMeters: number): SlowPeriod[] {
  if (mergeDistanceMeters <= 0 || periods.length <= 1) {
    return periods;
  }

  const sorted = [...periods].sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
  const merged: SlowPeriod[] = [];

  let group: SlowPeriod[] = [sorted[0]];
  let anchor = getPeriodAnchorPoint(sorted[0]);
  let i = 1;

  while (i < sorted.length) {
    const prev = group[group.length - 1];
    const current = sorted[i];

    if (canMergeIntoCluster(anchor, prev, current, mergeDistanceMeters)) {
      group.push(current);
      anchor = anchor ?? getPeriodAnchorPoint(current);
      i += 1;
      continue;
    }

    // 1-step lookahead: bridge across a single period whose GPS glitched away if the following period is back at the same stop
    const next = sorted[i + 1];
    if (next && canMergeIntoCluster(anchor, prev, next, mergeDistanceMeters)) {
      group.push(current, next);
      anchor = anchor ?? getPeriodAnchorPoint(next);
      i += 2;
      continue;
    }

    merged.push(combinePeriodGroup(group));
    group = [current];
    anchor = getPeriodAnchorPoint(current);
    i += 1;
  }

  merged.push(combinePeriodGroup(group));
  return merged;
}

/**
 * Determines whether a candidate period belongs to the current stop cluster
 */
function canMergeIntoCluster(
  clusterAnchor: [number, number] | null,
  previous: SlowPeriod,
  candidate: SlowPeriod,
  mergeDistanceMeters: number
): boolean {
  if (previous.hasDistance === false || candidate.hasDistance === false) {
    return false;
  }

  const routeDelta = Math.abs(candidate.startDistance - previous.endDistance);
  if (routeDelta > MAX_MERGE_ROUTE_DISTANCE_METERS) {
    return false;
  }

  const candidatePoints = getPeriodBoundaryPoints(candidate);
  if (candidatePoints.length === 0) {
    return false;
  }

  const referencePoints: [number, number][] = [];
  if (clusterAnchor) {
    referencePoints.push(clusterAnchor);
  }
  const previousEnd = getPeriodEndPoint(previous);
  if (previousEnd) {
    referencePoints.push(previousEnd);
  }

  return referencePoints.some(refPoint =>
    candidatePoints.some(candPoint => haversineDistanceMeters(refPoint, candPoint) <= mergeDistanceMeters)
  );
}

/**
 * Combines a group of one or more merged periods into a single SlowPeriod
 */
function combinePeriodGroup(group: SlowPeriod[]): SlowPeriod {
  if (group.length === 1) {
    return group[0];
  }

  const first = group[0];
  const last = group[group.length - 1];
  const allGaps = group.every(period => period.isGap);
  const mergedCount = group.reduce((total, period) => total + (period.mergedCount ?? 1), 0);
  const hasDistance = group.every(period => period.hasDistance !== false);
  const gapDurationSeconds = group.reduce(
    (total, period) => total + (period.gapDurationSeconds ?? (period.isGap ? periodDurationSeconds(period) : 0)),
    0
  );

  if (allGaps) {
    const gapDuration = group.reduce(
      (total, period) => total + (period.gapData?.gapDuration ?? (period.endTime.getTime() - period.startTime.getTime())),
      0
    );
    const gapDurationMinutes = Math.round(gapDuration / (1000 * 60));
    const startGpsPoint = group.map(getPeriodStartPoint).find((p): p is [number, number] => p !== null) ?? null;
    const endGpsPoint = [...group].reverse().map(getPeriodEndPoint).find((p): p is [number, number] => p !== null) ?? null;

    const combinedGap: TimestampGap = {
      startTime: first.startTime,
      endTime: last.endTime,
      gapDuration,
      gapDurationMinutes,
      gapDurationHours: gapDurationMinutes / 60,
      startDistance: first.startDistance,
      endDistance: last.endDistance,
      startGpsPoint,
      endGpsPoint,
      hasDistance,
    };

    return {
      startTime: first.startTime,
      endTime: last.endTime,
      recordCount: 0,
      startDistance: first.startDistance,
      endDistance: last.endDistance,
      gpsPoints: buildGpsPointsFromGap(combinedGap),
      isGap: true,
      gapData: combinedGap,
      mergedCount,
      gapDurationSeconds,
      hasDistance,
    };
  }

  const recordCount = group.reduce((total, period) => total + period.recordCount, 0);
  const gpsPoints = group.flatMap(period => period.gpsPoints);

  return {
    startTime: first.startTime,
    endTime: last.endTime,
    recordCount,
    startDistance: first.startDistance,
    endDistance: last.endDistance,
    gpsPoints,
    mergedCount,
    hasDistance,
    ...(gapDurationSeconds > 0 ? { gapDurationSeconds } : {}),
  };
}

function getPeriodStartPoint(period: SlowPeriod): [number, number] | null {
  return period.gapData?.startGpsPoint ?? period.gpsPoints[0] ?? null;
}

function getPeriodEndPoint(period: SlowPeriod): [number, number] | null {
  return period.gapData?.endGpsPoint ?? period.gpsPoints[period.gpsPoints.length - 1] ?? null;
}

function getPeriodAnchorPoint(period: SlowPeriod): [number, number] | null {
  return getPeriodStartPoint(period) ?? getPeriodEndPoint(period);
}

function getPeriodBoundaryPoints(period: SlowPeriod): [number, number][] {
  const start = getPeriodStartPoint(period);
  const end = getPeriodEndPoint(period);
  if (start && end) {
    return [start, end];
  }
  if (start) return [start];
  if (end) return [end];
  return [];
}

/**
 * Finds slow periods based on speed analysis
 */
function findSpeedBasedSlowPeriods(
  records: FitRecord[],
  selectedRanges: TimeRange[],
  gapThreshold: number
): SlowPeriod[] {
  const slowPeriods: SlowPeriod[] = [];
  let currentSlowSequence: FitRecord[] = [];

  // Turns the accumulated slow sequence (if it matches a selected range) into a period
  const flush = () => {
    const slowPeriod = processSlowSequence(currentSlowSequence, selectedRanges);
    if (slowPeriod) {
      slowPeriods.push(slowPeriod);
    }
  };

  let previousSample: DistanceTimestampSample | null = null;

  for (const record of records) {
    const sample = extractDistanceTimestampSample(record);
    const speed = resolveRecordSpeed(record, sample, previousSample);

    if (sample !== null && (previousSample === null || sample.timestampMs > previousSample.timestampMs)) {
      previousSample = sample;
    }

    if (speed === null) {
      continue;
    }

    if (speed >= SPEED_THRESHOLD) {
      flush();
      currentSlowSequence = [];
    } else if (shouldBreakSequenceForTimestampGap(currentSlowSequence, record, gapThreshold)) {
      flush();
      currentSlowSequence = [record];
    } else {
      currentSlowSequence.push(record);
    }
  }

  flush();

  return slowPeriods;
}

interface DistanceTimestampSample {
  timestampMs: number;
  distance: number;
}

/**
 * Resolves a record's speed in m/s: prefers finite `enhancedSpeed`, then finite `speed`,
 * then derives `deltaDistance / deltaTimeSeconds` relative to the previous valid sample.
 * Returns `null` when no valid speed can be determined so the caller skips the record.
 */
function resolveRecordSpeed(
  record: FitRecord,
  currentSample: DistanceTimestampSample | null,
  previousSample: DistanceTimestampSample | null
): number | null {
  if (isFiniteNumber(record.enhancedSpeed)) {
    return record.enhancedSpeed;
  }

  if (isFiniteNumber(record.speed)) {
    return record.speed;
  }

  if (currentSample === null || previousSample === null) {
    return null;
  }

  const deltaTimeMs = currentSample.timestampMs - previousSample.timestampMs;
  const deltaDistance = currentSample.distance - previousSample.distance;

  if (deltaTimeMs <= 0 || deltaDistance < 0) {
    return null;
  }

  const derivedSpeed = deltaDistance / (deltaTimeMs / 1000);
  return isFiniteNumber(derivedSpeed) ? derivedSpeed : null;
}

function extractDistanceTimestampSample(record: FitRecord): DistanceTimestampSample | null {
  const timestampMs = record.timestamp?.getTime();
  if (!isFiniteNumber(timestampMs) || !isFiniteNumber(record.distance)) {
    return null;
  }
  return { timestampMs, distance: record.distance };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Determines if a slow sequence should be broken due to a timestamp gap
 */
function shouldBreakSequenceForTimestampGap(
  currentSlowSequence: FitRecord[],
  record: FitRecord,
  gapThreshold: number
): boolean {
  if (currentSlowSequence.length === 0) {
    return false;
  }

  const previousRecord = currentSlowSequence[currentSlowSequence.length - 1];
  const currentTimestamp = record.timestamp?.getTime();
  const previousTimestamp = previousRecord.timestamp?.getTime();

  if (currentTimestamp == null || previousTimestamp == null) {
    return false;
  }

  const timeDifference = currentTimestamp - previousTimestamp;

  return timeDifference > gapThreshold;
}

/**
 * Converts the recording gaps that match the selected time ranges into slow-period form
 */
function findMatchingRecordingGaps(
  timestampGaps: TimestampGap[],
  selectedRanges: TimeRange[]
): SlowPeriod[] {
  return timestampGaps
    .filter(gap => selectedRanges.some(range => matchesTimeRange(range, gap.gapDuration)))
    .map(convertGapToPeriod);
}

/**
 * Converts a recording gap to the same format as slow periods for unified handling
 */
function convertGapToPeriod(gap: TimestampGap): SlowPeriod {
  return {
    startTime: gap.startTime,
    endTime: gap.endTime,
    recordCount: 0, // No records exist during a gap
    startDistance: gap.startDistance,
    endDistance: gap.endDistance,
    gpsPoints: buildGpsPointsFromGap(gap),
    isGap: true, // Flag to distinguish gaps from speed-based slow periods
    gapData: gap, // Preserve original gap data for specialized rendering
    ...(gap.hasDistance !== undefined ? { hasDistance: gap.hasDistance } : {}),
  };
}

/**
 * Builds GPS points array from available gap coordinates
 */
function buildGpsPointsFromGap(gap: TimestampGap): [number, number][] {
  if (gap.startGpsPoint && gap.endGpsPoint) {
    return [gap.startGpsPoint, gap.endGpsPoint];
  } else if (gap.startGpsPoint) {
    return [gap.startGpsPoint];
  } else if (gap.endGpsPoint) {
    return [gap.endGpsPoint];
  }
  return [];
}

/**
 * Detects recording gaps in FIT file data by analyzing timestamp differences between consecutive records.
 * Recording gaps occur when a GPS device is turned off, paused, or loses signal for extended periods.
 * Only gaps longer than the specified threshold are considered significant.
 *
 * @param threshold - Optional threshold in milliseconds. Defaults to DEFAULT_GAP_THRESHOLD_MS
 * @returns Gaps with timing, location, and distance information
 */
export function findTimestampGaps(records: FitRecord[], threshold?: number | null): TimestampGap[] {
  const gaps: TimestampGap[] = [];

  const gapThreshold = typeof threshold === 'number' ? threshold : DEFAULT_GAP_THRESHOLD_MS;

  // Iterate through consecutive record pairs to find timestamp jumps
  for (let i = 1; i < records.length; i++) {
    const previousRecord = records[i - 1];
    const currentRecord = records[i];

    // Skip records that don't have valid timestamps
    if (!previousRecord.timestamp || !currentRecord.timestamp) {
      continue;
    }

    // Calculate the time difference between consecutive records
    const previousTimestamp = previousRecord.timestamp.getTime();
    const currentTimestamp = currentRecord.timestamp.getTime();
    const timeDifference = currentTimestamp - previousTimestamp;

    // Check if the gap exceeds our threshold
    if (timeDifference > gapThreshold) {
      // Convert gap duration to more readable units
      const gapDurationMinutes = Math.round(timeDifference / (1000 * 60));
      const gapDurationHours = gapDurationMinutes / 60;

      const startGpsPoint = toGpsPoint(previousRecord);
      const endGpsPoint = toGpsPoint(currentRecord);

      // Create gap object with comprehensive information for analysis and display
      gaps.push({
        startTime: previousRecord.timestamp,  // When recording stopped
        endTime: currentRecord.timestamp,     // When recording resumed
        gapDuration: timeDifference,          // Gap duration in milliseconds
        gapDurationMinutes,
        gapDurationHours,
        startDistance: previousRecord.distance ?? 0,  // Distance when recording stopped
        endDistance: currentRecord.distance ?? 0,     // Distance when recording resumed
        startGpsPoint,
        endGpsPoint,
        hasDistance: typeof previousRecord.distance === 'number' && typeof currentRecord.distance === 'number',
      });
    }
  }

  return gaps;
}

/**
 * Processes a sequence of consecutive slow records to create a slow period object.
 * This function validates that the sequence duration matches the user's selected time ranges,
 * and extracts relevant information like GPS coordinates, distances, and timing.
 *
 * @param currentSlowSequence - Consecutive FIT records where speed < SPEED_THRESHOLD
 * @returns The slow period with timing and location data, or null if no selected range matches
 */
export function processSlowSequence(currentSlowSequence: FitRecord[], selectedRanges: TimeRange[]): SlowPeriod | null {
  // Early return for empty sequences - no slow period to process
  if (currentSlowSequence.length === 0) return null;

  // Extract boundary records to calculate the overall duration of this slow period
  const startRecord = currentSlowSequence[0];
  const endRecord = currentSlowSequence[currentSlowSequence.length - 1];
  const startTimestamp = startRecord.timestamp?.getTime();
  const endTimestamp = endRecord.timestamp?.getTime();

  if (startTimestamp == null || endTimestamp == null) {
    return null;
  }

  const durationMs = endTimestamp - startTimestamp;

  // Check if this slow period's duration falls within any of the user's selected time ranges
  // This filtering allows users to focus on specific types of stops (e.g., only long breaks)
  const matchesRange = selectedRanges.some(range =>
    matchesTimeRange(range, durationMs)
  );

  // Only create a period object if it matches the user's filtering criteria
  if (matchesRange) {
    // Extract distance information to show where in the ride this slow period occurred
    const hasDistance = typeof startRecord.distance === 'number' && typeof endRecord.distance === 'number';
    const startDistance = startRecord.distance ?? 0;
    const endDistance = endRecord.distance ?? startDistance; // Fallback if no end distance

    // Return comprehensive slow period object for display and map rendering
    return {
      startTime: startRecord.timestamp!,    // When the slow period began
      endTime: endRecord.timestamp!,        // When the slow period ended
      recordCount: currentSlowSequence.length,  // Number of GPS records in this period
      startDistance: startDistance,        // Distance marker at start of slow period
      endDistance: endDistance,           // Distance marker at end of slow period
      gpsPoints: convertGpsCoordinates(currentSlowSequence),  // GPS trail during slow period
      hasDistance,
    };
  }

  // Return null if this slow period doesn't match the user's selected time ranges
  return null;
}
