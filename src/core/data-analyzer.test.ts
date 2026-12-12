import { describe, expect, it, beforeEach } from 'vitest';

import {
  findSlowPeriodsWithRanges,
  findTimestampGaps,
  mergeNearbyPeriods,
  processSlowSequence,
} from './data-analyzer';
import { SEMICIRCLE_TO_DEGREES } from '../utils/gps-utils';
import type { FitRecord, SlowPeriod, TimeRange, TimestampGap } from '../types/app-types';

const toSemicircle = (degrees: number): number => Math.round(degrees / SEMICIRCLE_TO_DEGREES);

const speedBasedPeriods = (records: FitRecord[], ranges: TimeRange[], gapThreshold: number) =>
  findSlowPeriodsWithRanges(records, ranges, gapThreshold).filter(period => !period.isGap);

const gapPeriods = (records: FitRecord[], ranges: TimeRange[], gapThreshold: number) =>
  findSlowPeriodsWithRanges(records, ranges, gapThreshold).filter(period => period.isGap);

const periodsFromGap = (gap: TimestampGap) => findSlowPeriodsWithRanges([], ['2to5', '5to10', '10to30'], 120_000, [gap]);

describe('data-analyzer helpers', () => {
  describe('findSlowPeriodsWithRanges with precomputed gaps', () => {
    it('derives recording-gap periods from the supplied gaps rather than rescanning records', () => {
      const baseTime = new Date('2024-01-01T05:00:00Z');
      const records: FitRecord[] = [
        { timestamp: baseTime, speed: 5, distance: 0 },
        { timestamp: new Date(baseTime.getTime() + 60_000), speed: 5, distance: 100 },
      ];
      const suppliedGap: TimestampGap = {
        startTime: baseTime,
        endTime: new Date(baseTime.getTime() + 8 * 60_000),
        gapDuration: 8 * 60_000,
        gapDurationMinutes: 8,
        gapDurationHours: 8 / 60,
        startDistance: 0,
        endDistance: 1000,
        startGpsPoint: null,
        endGpsPoint: null,
      };

      const periods = findSlowPeriodsWithRanges(records, ['5to10'], 120_000, [suppliedGap]);

      expect(periods).toHaveLength(1);
      expect(periods[0].gapData).toBe(suppliedGap);
    });
  });

  describe('speed-based slow periods', () => {
    const baseTime = new Date('2024-01-01T00:00:00Z');

    const createRecord = (offsetMs: number, speed: number, extras: Partial<FitRecord> = {}): FitRecord => ({
      timestamp: new Date(baseTime.getTime() + offsetMs),
      speed,
      distance: extras.distance ?? offsetMs / 1000,
      positionLat: extras.positionLat,
      positionLong: extras.positionLong,
    });

    it('groups slow sequences and splits on large timestamp gaps', () => {
      const records: FitRecord[] = [
        createRecord(0, 2.0),
        createRecord(60_000, 0.2, { positionLat: toSemicircle(52.0), positionLong: toSemicircle(-1.0) }),
        createRecord(120_000, 0.3, { positionLat: toSemicircle(52.0005), positionLong: toSemicircle(-1.0005) }),
        createRecord(180_000, 0.4, { positionLat: toSemicircle(52.001), positionLong: toSemicircle(-1.001) }),
        createRecord(240_000, 1.2),
        createRecord(600_000, 0.3, { positionLat: toSemicircle(52.01), positionLong: toSemicircle(-1.01) }),
        createRecord(660_000, 0.3, { positionLat: toSemicircle(52.0105), positionLong: toSemicircle(-1.0105) }),
        createRecord(720_000, 0.3, { positionLat: toSemicircle(52.011), positionLong: toSemicircle(-1.011) }),
      ];

      const periods = speedBasedPeriods(records, ['2to5'], 120_000);

      expect(periods).toHaveLength(2);

      expect(periods[0].recordCount).toBe(3);
      expect(periods[0].startTime.getTime()).toBe(new Date(baseTime.getTime() + 60_000).getTime());
      expect(periods[0].endTime.getTime()).toBe(new Date(baseTime.getTime() + 180_000).getTime());

      expect(periods[1].recordCount).toBe(3);
      expect(periods[1].startTime.getTime()).toBe(new Date(baseTime.getTime() + 600_000).getTime());
      expect(periods[1].endTime.getTime()).toBe(new Date(baseTime.getTime() + 720_000).getTime());
    });

    it('returns empty array when no ranges selected', () => {
      const records: FitRecord[] = [
        createRecord(0, 0.5, { distance: 0 }),
        createRecord(5 * 60_000, 0.5, { distance: 0 }),
      ];

      expect(findSlowPeriodsWithRanges(records, [])).toEqual([]);
    });

    it('handles empty records array', () => {
      expect(findSlowPeriodsWithRanges([], ['2to5', '5to10'])).toEqual([]);
    });

    it('finds slow periods that match selected time ranges', () => {
      const records: FitRecord[] = [
        createRecord(0, 2.0, { distance: 0 }),
        createRecord(60_000, 2.0, { distance: 100 }),
        // 6-minute slow period (matches 5to10)
        createRecord(120_000, 0.5, { distance: 200 }),
        createRecord(180_000, 0.5, { distance: 220 }),
        createRecord(240_000, 0.5, { distance: 240 }),
        createRecord(300_000, 0.5, { distance: 260 }),
        createRecord(360_000, 0.5, { distance: 280 }),
        createRecord(480_000, 0.5, { distance: 300 }),
        createRecord(540_000, 2.0, { distance: 400 }),
      ];

      const result = findSlowPeriodsWithRanges(records, ['5to10']);

      expect(result).toHaveLength(1);
      expect(result[0].startTime).toEqual(records[2].timestamp);
      expect(result[0].endTime).toEqual(records[7].timestamp);
      expect(result[0].recordCount).toBe(6);
      expect(result[0].isGap).toBeUndefined();
    });

    it('filters out slow periods that do not match selected ranges', () => {
      const records: FitRecord[] = [
        createRecord(0, 0.5, { distance: 0 }),
        createRecord(60_000, 0.5, { distance: 20 }),
        createRecord(180_000, 0.5, { distance: 40 }),
        createRecord(240_000, 2.0, { distance: 100 }),
      ];

      expect(findSlowPeriodsWithRanges(records, ['5to10'])).toHaveLength(0);
    });

    it('handles multiple slow periods with different ranges and sorts chronologically', () => {
      const records: FitRecord[] = [
        // 3-minute slow period (matches 2to5)
        createRecord(0, 0.5, { distance: 0 }),
        createRecord(60_000, 0.5, { distance: 20 }),
        createRecord(180_000, 0.5, { distance: 40 }),
        createRecord(240_000, 2.0, { distance: 100 }),
        // 7-minute slow period (matches 5to10)
        createRecord(300_000, 0.5, { distance: 150 }),
        createRecord(360_000, 0.5, { distance: 170 }),
        createRecord(420_000, 0.5, { distance: 190 }),
        createRecord(480_000, 0.5, { distance: 210 }),
        createRecord(540_000, 0.5, { distance: 230 }),
        createRecord(600_000, 0.5, { distance: 250 }),
        createRecord(720_000, 0.5, { distance: 270 }),
        createRecord(780_000, 2.0, { distance: 350 }),
      ];

      const result = findSlowPeriodsWithRanges(records, ['2to5', '5to10']);

      expect(result).toHaveLength(2);
      expect(result[0].startTime).toEqual(records[0].timestamp);
      expect(result[1].startTime).toEqual(records[4].timestamp);
      expect(result[0].startTime.getTime()).toBeLessThan(result[1].startTime.getTime());
    });

    it('uses enhanced speed over regular speed when available', () => {
      const records: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), speed: 2.0, enhancedSpeed: 0.5, distance: 0 },
        { timestamp: new Date(baseTime.getTime() + 60_000), speed: 2.0, enhancedSpeed: 0.5, distance: 30 },
        { timestamp: new Date(baseTime.getTime() + 120_000), speed: 2.0, enhancedSpeed: 0.5, distance: 50 },
        { timestamp: new Date(baseTime.getTime() + 240_000), speed: 5.0, enhancedSpeed: 5.0, distance: 100 },
      ];

      const result = findSlowPeriodsWithRanges(records, ['2to5']);

      expect(result).toHaveLength(1);
      expect(result[0].recordCount).toBe(3);
    });

    it('handles activity ending with slow period', () => {
      const records: FitRecord[] = [
        createRecord(0, 2.0, { distance: 0 }),
        createRecord(60_000, 0.5, { distance: 100 }),
        createRecord(120_000, 0.5, { distance: 120 }),
        createRecord(180_000, 0.5, { distance: 140 }),
        createRecord(240_000, 0.5, { distance: 160 }),
        createRecord(300_000, 0.5, { distance: 180 }),
        createRecord(420_000, 0.5, { distance: 200 }),
      ];

      const result = findSlowPeriodsWithRanges(records, ['5to10']);

      expect(result).toHaveLength(1);
      expect(result[0].startTime).toEqual(records[1].timestamp);
      expect(result[0].endTime).toEqual(records[6].timestamp);
    });

    it('handles records with missing speed data', () => {
      const records: FitRecord[] = [
        createRecord(0, 2.0, { distance: 0 }),
        // Record with no speed data: 100m / 60s = 1.67 m/s (fast)
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 100 },
        // 20m / 120s = 0.17 m/s (slow)
        { timestamp: new Date(baseTime.getTime() + 180_000), distance: 120 },
        // 20m / 120s = 0.17 m/s (slow)
        { timestamp: new Date(baseTime.getTime() + 300_000), distance: 140 },
        createRecord(360_000, 2.0, { distance: 200 }),
      ];

      const result = findSlowPeriodsWithRanges(records, ['2to5']);

      expect(result).toHaveLength(1);
      expect(result[0].recordCount).toBe(2);
    });

    it('includes GPS coordinates when available', () => {
      const records: FitRecord[] = [
        createRecord(0, 0.5, { distance: 0, positionLat: 612553967, positionLong: -2193335 }),
        createRecord(180_000, 0.5, { distance: 40, positionLat: 612553968, positionLong: -2193336 }),
        createRecord(240_000, 2.0, { distance: 100 }),
      ];

      const result = findSlowPeriodsWithRanges(records, ['2to5']);

      expect(result).toHaveLength(1);
      expect(result[0].gpsPoints.length).toBeGreaterThan(0);
    });

    it('treats enhancedSpeed of 0 as stopped instead of falling through to nonzero speed', () => {
      const records: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), enhancedSpeed: 5.0, speed: 5.0, distance: 0 },
        { timestamp: new Date(baseTime.getTime() + 60_000), enhancedSpeed: 0, speed: 5.0, distance: 100 },
        { timestamp: new Date(baseTime.getTime() + 120_000), enhancedSpeed: 0, speed: 5.0, distance: 100 },
        { timestamp: new Date(baseTime.getTime() + 180_000), enhancedSpeed: 0, speed: 5.0, distance: 100 },
        { timestamp: new Date(baseTime.getTime() + 240_000), enhancedSpeed: 5.0, speed: 5.0, distance: 400 },
      ];

      const periods = speedBasedPeriods(records, ['2to5'], 120_000);

      expect(periods).toHaveLength(1);
      expect(periods[0].recordCount).toBe(3);
      expect(periods[0].startTime).toEqual(new Date(baseTime.getTime() + 60_000));
      expect(periods[0].endTime).toEqual(new Date(baseTime.getTime() + 180_000));
    });

    it('falls back to finite speed when enhancedSpeed is non-finite', () => {
      const records: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), enhancedSpeed: Number.NaN, speed: 3.0, distance: 0 },
        { timestamp: new Date(baseTime.getTime() + 60_000), enhancedSpeed: Number.POSITIVE_INFINITY, speed: 0.2, distance: 10 },
        { timestamp: new Date(baseTime.getTime() + 120_000), enhancedSpeed: Number.NaN, speed: 0.2, distance: 20 },
        { timestamp: new Date(baseTime.getTime() + 180_000), enhancedSpeed: Number.NEGATIVE_INFINITY, speed: 0.2, distance: 30 },
        { timestamp: new Date(baseTime.getTime() + 240_000), enhancedSpeed: Number.NaN, speed: 3.0, distance: 210 },
      ];

      const periods = speedBasedPeriods(records, ['2to5'], 120_000);

      expect(periods).toHaveLength(1);
      expect(periods[0].recordCount).toBe(3);
    });

    it('derives speed from distance and time deltas when speed fields are missing', () => {
      const records: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), distance: 0 },
        // Fast: 300m / 60s = 5.0 m/s
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 300 },
        // At threshold: 45m / 60s = 0.75 m/s (fast, not slow)
        { timestamp: new Date(baseTime.getTime() + 120_000), distance: 345 },
        // Slow: 10m / 60s = 0.167 m/s
        { timestamp: new Date(baseTime.getTime() + 180_000), distance: 355 },
        // Stopped: 0m / 60s = 0 m/s
        { timestamp: new Date(baseTime.getTime() + 240_000), distance: 355 },
        // Slow: 20m / 60s = 0.333 m/s
        { timestamp: new Date(baseTime.getTime() + 300_000), distance: 375 },
        // Fast: 300m / 60s = 5.0 m/s
        { timestamp: new Date(baseTime.getTime() + 360_000), distance: 675 },
      ];

      const periods = speedBasedPeriods(records, ['2to5'], 120_000);

      expect(periods).toHaveLength(1);
      expect(periods[0].recordCount).toBe(3);
      expect(periods[0].startTime).toEqual(new Date(baseTime.getTime() + 180_000));
      expect(periods[0].endTime).toEqual(new Date(baseTime.getTime() + 300_000));
    });

    it('does not count an entire fast ride without speed fields as stopped', () => {
      const records: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), distance: 0 },
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 300 },
        { timestamp: new Date(baseTime.getTime() + 120_000), distance: 600 },
        { timestamp: new Date(baseTime.getTime() + 180_000), distance: 900 },
        { timestamp: new Date(baseTime.getTime() + 240_000), distance: 1200 },
      ];

      const periods = speedBasedPeriods(records, ['2to5', '5to10'], 120_000);

      expect(periods).toHaveLength(0);
    });

    it('skips the first record when speed is missing, using it only as a baseline for the next record', () => {
      const records: FitRecord[] = [
        // First record has no speed -> skipped (not counted as slow)
        { timestamp: new Date(baseTime.getTime()), distance: 0 },
        // 10m / 60s = 0.167 m/s (slow, starts sequence at t+60s)
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 10 },
        // 10m / 60s = 0.167 m/s (slow, t+120s -> total slow span is 60s < 2 min)
        { timestamp: new Date(baseTime.getTime() + 120_000), distance: 20 },
        // Fast: 300m / 60s = 5.0 m/s
        { timestamp: new Date(baseTime.getTime() + 180_000), distance: 320 },
      ];

      // If record 0 had been counted as stopped, 0..120s would form a 2-minute period.
      expect(speedBasedPeriods(records, ['2to5'], 120_000)).toHaveLength(0);
    });

    it('falls back to distance/time delta when both enhancedSpeed and speed are non-finite', () => {
      const records: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), enhancedSpeed: Number.NaN, speed: Number.POSITIVE_INFINITY, distance: 0 },
        { timestamp: new Date(baseTime.getTime() + 60_000), enhancedSpeed: Number.NaN, speed: Number.NEGATIVE_INFINITY, distance: 300 },
        { timestamp: new Date(baseTime.getTime() + 120_000), enhancedSpeed: Number.NaN, speed: Number.NaN, distance: 310 },
        { timestamp: new Date(baseTime.getTime() + 180_000), enhancedSpeed: Number.NaN, speed: Number.NaN, distance: 320 },
        { timestamp: new Date(baseTime.getTime() + 240_000), enhancedSpeed: Number.NaN, speed: Number.NaN, distance: 330 },
        { timestamp: new Date(baseTime.getTime() + 300_000), enhancedSpeed: Number.NaN, speed: Number.NaN, distance: 630 },
      ];

      const periods = speedBasedPeriods(records, ['2to5'], 120_000);

      expect(periods).toHaveLength(1);
      expect(periods[0].recordCount).toBe(3);
      expect(periods[0].startTime).toEqual(new Date(baseTime.getTime() + 120_000));
      expect(periods[0].endTime).toEqual(new Date(baseTime.getTime() + 240_000));
    });

    it('skips records with neither speed nor distance/timestamp rather than counting them as stopped', () => {
      const noSpeedOrDistance: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()) },
        { timestamp: new Date(baseTime.getTime() + 60_000) },
        { timestamp: new Date(baseTime.getTime() + 120_000) },
        { timestamp: new Date(baseTime.getTime() + 180_000) },
      ];

      expect(speedBasedPeriods(noSpeedOrDistance, ['2to5'], 120_000)).toHaveLength(0);

      const withMidStreamInvalidRecords: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), distance: 0 },
        // Missing distance -> skipped without overwriting baseline
        { timestamp: new Date(baseTime.getTime() + 30_000) },
        // Missing timestamp -> skipped without overwriting baseline
        { distance: 5 },
        // Invalid Date -> skipped without overwriting baseline
        { timestamp: new Date('invalid'), distance: 8 },
        // Non-finite distance -> skipped without overwriting baseline
        { timestamp: new Date(baseTime.getTime() + 45_000), distance: Number.NaN },
        // Derived against record 0 (0m -> 10m in 60s = 0.167 m/s, slow)
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 10 },
        // Missing distance in middle of slow sequence -> skipped (not added to slow recordCount)
        { timestamp: new Date(baseTime.getTime() + 120_000) },
        // Derived against t+60s (10m -> 20m in 120s = 0.083 m/s, slow)
        { timestamp: new Date(baseTime.getTime() + 180_000), distance: 20 },
        // Fast: 300m / 60s = 5.0 m/s
        { timestamp: new Date(baseTime.getTime() + 240_000), distance: 320 },
      ];

      const periods = speedBasedPeriods(withMidStreamInvalidRecords, ['2to5'], 120_000);

      expect(periods).toHaveLength(1);
      expect(periods[0].recordCount).toBe(2);
      expect(periods[0].startTime).toEqual(new Date(baseTime.getTime() + 60_000));
      expect(periods[0].endTime).toEqual(new Date(baseTime.getTime() + 180_000));
    });

    it('skips missing-speed records with non-positive time deltas (duplicate or out-of-order timestamps)', () => {
      const duplicateAndBackwards: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), distance: 0 },
        // Fast: 300m / 60s = 5.0 m/s
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 300 },
        // Duplicate timestamp (dt = 0) -> skipped, must NOT become slow (NaN)
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 300 },
        // Out-of-order earlier timestamp (dt = -30s) -> skipped, must NOT regress baseline
        { timestamp: new Date(baseTime.getTime() + 30_000), distance: 150 },
        // Fast relative to t+60s (600m - 300m = 300m in 60s = 5.0 m/s)
        { timestamp: new Date(baseTime.getTime() + 120_000), distance: 600 },
        // Duplicate timestamp during a slow period -> skipped (not counted in recordCount)
        { timestamp: new Date(baseTime.getTime() + 180_000), distance: 610 },
        { timestamp: new Date(baseTime.getTime() + 180_000), distance: 610 },
        { timestamp: new Date(baseTime.getTime() + 240_000), distance: 620 },
        { timestamp: new Date(baseTime.getTime() + 300_000), distance: 630 },
      ];

      const periods = speedBasedPeriods(duplicateAndBackwards, ['2to5'], 120_000);

      expect(periods).toHaveLength(1);
      expect(periods[0].recordCount).toBe(3);
      expect(periods[0].startTime).toEqual(new Date(baseTime.getTime() + 180_000));
      expect(periods[0].endTime).toEqual(new Date(baseTime.getTime() + 300_000));
    });

    it('skips missing-speed records with negative distance deltas and recovers after a distance reset', () => {
      const decreasingDistances: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), distance: 500 },
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 400 },
        { timestamp: new Date(baseTime.getTime() + 120_000), distance: 300 },
        { timestamp: new Date(baseTime.getTime() + 180_000), distance: 200 },
      ];

      expect(speedBasedPeriods(decreasingDistances, ['2to5'], 120_000)).toHaveLength(0);

      const recordsWithDistanceReset: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), distance: 500 },
        // Fast: 800 - 500 = 300m / 60s = 5.0 m/s
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 800 },
        // Negative distance delta (distance reset to 0) -> skipped, must NOT be treated as slow
        { timestamp: new Date(baseTime.getTime() + 120_000), distance: 0 },
        // Recovers from reset baseline: 300m / 60s = 5.0 m/s (fast)
        { timestamp: new Date(baseTime.getTime() + 180_000), distance: 300 },
        // Slow sequence after reset: 10m / 60s each, with one negative glitch mid-sequence
        { timestamp: new Date(baseTime.getTime() + 240_000), distance: 310 },
        { timestamp: new Date(baseTime.getTime() + 270_000), distance: 305 },
        { timestamp: new Date(baseTime.getTime() + 300_000), distance: 320 },
        { timestamp: new Date(baseTime.getTime() + 360_000), distance: 330 },
      ];

      const periods = speedBasedPeriods(recordsWithDistanceReset, ['2to5'], 120_000);

      expect(periods).toHaveLength(1);
      expect(periods[0].recordCount).toBe(3);
      expect(periods[0].startTime).toEqual(new Date(baseTime.getTime() + 240_000));
      expect(periods[0].endTime).toEqual(new Date(baseTime.getTime() + 360_000));
    });

    it('splits missing-speed slow periods across a timestamp gap exceeding gapThreshold', () => {
      const records: FitRecord[] = [
        // Baseline
        { timestamp: new Date(baseTime.getTime()), distance: 0 },
        // First 2-minute slow period: t+60s .. t+180s
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 10 },
        { timestamp: new Date(baseTime.getTime() + 120_000), distance: 20 },
        { timestamp: new Date(baseTime.getTime() + 180_000), distance: 30 },
        // 5-minute recording gap (> 2-minute gapThreshold)
        // Second 2-minute slow period: t+480s .. t+600s
        { timestamp: new Date(baseTime.getTime() + 480_000), distance: 40 },
        { timestamp: new Date(baseTime.getTime() + 540_000), distance: 50 },
        { timestamp: new Date(baseTime.getTime() + 600_000), distance: 60 },
      ];

      const periods = speedBasedPeriods(records, ['2to5'], 120_000);

      expect(periods).toHaveLength(2);
      expect(periods[0].startTime).toEqual(new Date(baseTime.getTime() + 60_000));
      expect(periods[0].endTime).toEqual(new Date(baseTime.getTime() + 180_000));
      expect(periods[0].recordCount).toBe(3);
      expect(periods[1].startTime).toEqual(new Date(baseTime.getTime() + 480_000));
      expect(periods[1].endTime).toEqual(new Date(baseTime.getTime() + 600_000));
      expect(periods[1].recordCount).toBe(3);
    });

    it('does not fabricate a slow period across a recording gap during a fast ride without speed fields', () => {
      const records: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), distance: 0 },
        { timestamp: new Date(baseTime.getTime() + 60_000), distance: 300 },
        // 10-minute recording gap with unchanged distance
        { timestamp: new Date(baseTime.getTime() + 660_000), distance: 300 },
        { timestamp: new Date(baseTime.getTime() + 720_000), distance: 600 },
      ];

      expect(speedBasedPeriods(records, ['2to5', '5to10', '10to30'], 120_000)).toHaveLength(0);
      expect(gapPeriods(records, ['10to30'], 120_000)).toHaveLength(1);
    });
  });

  describe('findTimestampGaps', () => {
    it('identifies gaps larger than threshold', () => {
      const records: FitRecord[] = [
        {
          timestamp: new Date('2024-01-01T10:00:00Z'),
          distance: 1000,
          positionLat: 612553967,
          positionLong: -2193335,
        },
        {
          timestamp: new Date('2024-01-01T10:10:00Z'),
          distance: 1000,
          positionLat: 612553968,
          positionLong: -2193336,
        },
      ];

      const gaps = findTimestampGaps(records, 5 * 60_000);

      expect(gaps).toHaveLength(1);
      expect(gaps[0].gapDurationMinutes).toBe(10);
      expect(gaps[0].startTime).toEqual(records[0].timestamp);
      expect(gaps[0].endTime).toEqual(records[1].timestamp);
      expect(gaps[0].startGpsPoint).toHaveLength(2);
      expect(gaps[0].endGpsPoint).toHaveLength(2);
    });

    it('ignores gaps smaller than threshold', () => {
      const records: FitRecord[] = [
        { timestamp: new Date('2024-01-01T10:00:00Z'), distance: 1000 },
        { timestamp: new Date('2024-01-01T10:02:00Z'), distance: 1000 },
      ];

      expect(findTimestampGaps(records, 5 * 60_000)).toHaveLength(0);
    });

    it('handles records without GPS coordinates', () => {
      const records: FitRecord[] = [
        { timestamp: new Date('2024-01-01T10:00:00Z'), distance: 1000 },
        { timestamp: new Date('2024-01-01T10:10:00Z'), distance: 1000 },
      ];

      const gaps = findTimestampGaps(records, 5 * 60_000);

      expect(gaps).toHaveLength(1);
      expect(gaps[0].startGpsPoint).toBeNull();
      expect(gaps[0].endGpsPoint).toBeNull();
    });

    it('handles empty records array', () => {
      expect(findTimestampGaps([])).toEqual([]);
    });

    it('skips records without timestamps', () => {
      const records: FitRecord[] = [
        { distance: 1000 },
        { timestamp: new Date('2024-01-01T10:00:00Z'), distance: 1000 },
      ];

      expect(findTimestampGaps(records)).toHaveLength(0);
    });
  });

  describe('splitting slow sequences on timestamp gaps', () => {
    const baseTime = new Date('2024-01-01T00:00:00Z');
    const slowRecord = (offsetMs: number): FitRecord => ({
      timestamp: new Date(baseTime.getTime() + offsetMs),
      speed: 0.2,
      distance: 0,
    });

    it('keeps slow records whose spacing is within the threshold in one period', () => {
      const records = [slowRecord(0), slowRecord(100_000), slowRecord(200_000)];

      const periods = speedBasedPeriods(records, ['2to5'], 120_000);

      expect(periods).toHaveLength(1);
      expect(periods[0].recordCount).toBe(3);
    });

    it('starts a new period when the spacing exceeds the threshold', () => {
      const records = [
        slowRecord(0), slowRecord(100_000), slowRecord(200_000),
        slowRecord(500_000), slowRecord(600_000), slowRecord(700_000),
      ];

      const periods = speedBasedPeriods(records, ['2to5'], 120_000);

      expect(periods.map(period => period.recordCount)).toEqual([3, 3]);
    });
  });

  describe('recording gaps', () => {
    const baseTime = new Date('2024-01-01T05:00:00Z');

    const lat1 = 52.0;
    const lon1 = -1.2;
    const lat2 = 52.5;
    const lon2 = -1.25;

    const records: FitRecord[] = [
      {
        timestamp: baseTime,
        distance: 0,
        positionLat: toSemicircle(lat1),
        positionLong: toSemicircle(lon1),
      },
      {
        timestamp: new Date(baseTime.getTime() + 8 * 60 * 1000),
        distance: 1000,
        positionLat: toSemicircle(lat2),
        positionLong: toSemicircle(lon2),
      },
    ];

    it('converts qualifying recording gaps into slow-period objects', () => {
      const gaps = gapPeriods(records, ['5to10'], 120_000);

      expect(gaps).toHaveLength(1);

      const [gap] = gaps;
      expect(gap.isGap).toBe(true);
      expect(gap.recordCount).toBe(0);
      expect(gap.startDistance).toBe(0);
      expect(gap.endDistance).toBe(1000);
      expect(gap.gpsPoints).toHaveLength(2);
      expect(gap.gpsPoints[0][0]).toBeCloseTo(lat1, 6);
      expect(gap.gpsPoints[0][1]).toBeCloseTo(lon1, 6);
      expect(gap.gpsPoints[1][0]).toBeCloseTo(lat2, 6);
      expect(gap.gpsPoints[1][1]).toBeCloseTo(lon2, 6);
      expect(gap.gapData?.gapDurationMinutes).toBe(8);
    });

    it('returns an empty list when no gaps match the selected ranges', () => {
      const gaps = gapPeriods(records, ['2to5'], 120_000);
      expect(gaps).toHaveLength(0);
    });

    describe('range boundaries', () => {
      const gapRecords = (durationMs: number): FitRecord[] => [
        { timestamp: baseTime, distance: 0 },
        { timestamp: new Date(baseTime.getTime() + durationMs), distance: 1000 },
      ];

      it('buckets a 4m40s gap into 2to5, not 5to10', () => {
        const fourMinutesForty = (4 * 60 + 40) * 1000;

        expect(gapPeriods(gapRecords(fourMinutesForty), ['2to5'], 60_000)).toHaveLength(1);
        expect(gapPeriods(gapRecords(fourMinutesForty), ['5to10'], 60_000)).toHaveLength(0);
      });

      it('still reports gapDurationMinutes rounded to whole minutes', () => {
        const fourMinutesForty = (4 * 60 + 40) * 1000;

        const [gap] = gapPeriods(gapRecords(fourMinutesForty), ['2to5'], 60_000);

        expect(gap.gapData?.gapDurationMinutes).toBe(5);
      });

      it.each([
        { label: 'just under 5 minutes', durationMs: 5 * 60_000 - 1, range: '2to5' },
        { label: 'exactly 5 minutes', durationMs: 5 * 60_000, range: '5to10' },
        { label: 'just over 5 minutes', durationMs: 5 * 60_000 + 1, range: '5to10' },
      ] as const)('buckets a gap of $label into $range', ({ durationMs, range }) => {
        const otherRange = range === '2to5' ? '5to10' : '2to5';

        expect(gapPeriods(gapRecords(durationMs), [range], 60_000)).toHaveLength(1);
        expect(gapPeriods(gapRecords(durationMs), [otherRange], 60_000)).toHaveLength(0);
      });
    });
  });

  describe('processSlowSequence range boundaries', () => {
    const baseTime = new Date('2024-01-01T05:00:00Z');

    const slowSequence = (durationMs: number): FitRecord[] => [
      { timestamp: baseTime, speed: 0.2, distance: 0 },
      { timestamp: new Date(baseTime.getTime() + durationMs), speed: 0.2, distance: 0 },
    ];

    it.each([
      { label: '4m40s', durationMs: (4 * 60 + 40) * 1000, range: '2to5' },
      { label: 'just under 5 minutes', durationMs: 5 * 60_000 - 1, range: '2to5' },
      { label: 'exactly 5 minutes', durationMs: 5 * 60_000, range: '5to10' },
      { label: 'just over 5 minutes', durationMs: 5 * 60_000 + 1, range: '5to10' },
    ] as const)('buckets a slow period of $label into $range', ({ durationMs, range }) => {
      const otherRange = range === '2to5' ? '5to10' : '2to5';

      expect(processSlowSequence(slowSequence(durationMs), [range])).not.toBeNull();
      expect(processSlowSequence(slowSequence(durationMs), [otherRange])).toBeNull();
    });

    it('processes slow sequence metadata and GPS points', () => {
      const records: FitRecord[] = [
        {
          timestamp: new Date('2024-01-01T10:00:00Z'),
          distance: 1000,
          positionLat: 612553967,
          positionLong: -2193335,
        },
        {
          timestamp: new Date('2024-01-01T10:05:00Z'),
          distance: 1000,
          positionLat: 612553968,
          positionLong: -2193336,
        },
      ];

      const result = processSlowSequence(records, ['2to5', '5to10']);

      expect(result).not.toBeNull();
      expect(result?.startTime).toEqual(records[0].timestamp);
      expect(result?.endTime).toEqual(records[1].timestamp);
      expect(result?.recordCount).toBe(2);
      expect(result?.startDistance).toBe(1000);
      expect(result?.endDistance).toBe(1000);
      expect(result?.gpsPoints).toHaveLength(2);
    });

    it('returns null for empty sequence', () => {
      expect(processSlowSequence([], ['2to5'])).toBeNull();
    });

    it('uses start distance as fallback when end distance is missing', () => {
      const records: FitRecord[] = [
        {
          timestamp: new Date('2024-01-01T10:00:00Z'),
          distance: 1000,
          positionLat: 612553967,
          positionLong: -2193335,
        },
        {
          timestamp: new Date('2024-01-01T10:03:00Z'),
          positionLat: 612553968,
          positionLong: -2193336,
        },
      ];

      const result = processSlowSequence(records, ['2to5']);

      expect(result?.endDistance).toBe(1000);
    });
  });

  describe('recording gap periods', () => {
    let gap: TimestampGap;

    beforeEach(() => {
      gap = {
        startTime: new Date('2024-01-01T09:00:00Z'),
        endTime: new Date('2024-01-01T09:10:00Z'),
        gapDuration: 600_000,
        gapDurationMinutes: 10,
        gapDurationHours: 10 / 60,
        startDistance: 1500,
        endDistance: 1700,
        startGpsPoint: [52.1, -1.25],
        endGpsPoint: [52.11, -1.3],
      };
    });

    it('wraps a timestamp gap in a slow-period compatible object', () => {
      const [period] = periodsFromGap(gap);

      expect(period.isGap).toBe(true);
      expect(period.recordCount).toBe(0);
      expect(period.startTime).toBe(gap.startTime);
      expect(period.endTime).toBe(gap.endTime);
      expect(period.startDistance).toBe(gap.startDistance);
      expect(period.endDistance).toBe(gap.endDistance);
      expect(period.gapData).toBe(gap);
    });
  });

  describe('recording gap GPS points', () => {
    const baseGap: TimestampGap = {
      startTime: new Date('2024-01-01T09:00:00Z'),
      endTime: new Date('2024-01-01T09:05:00Z'),
      gapDuration: 300_000,
      gapDurationMinutes: 5,
      gapDurationHours: 5 / 60,
      startDistance: 0,
      endDistance: 0,
      startGpsPoint: null,
      endGpsPoint: null,
    };

    it('returns both start and end points when available', () => {
      const [{ gpsPoints: points }] = periodsFromGap({
        ...baseGap,
        startGpsPoint: [1, 2],
        endGpsPoint: [3, 4],
      });
      expect(points).toEqual([[1, 2], [3, 4]]);
    });

    it('falls back to single start point when end point missing', () => {
      const [{ gpsPoints: points }] = periodsFromGap({
        ...baseGap,
        startGpsPoint: [5, 6],
      });
      expect(points).toEqual([[5, 6]]);
    });

    it('falls back to single end point when start point missing', () => {
      const [{ gpsPoints: points }] = periodsFromGap({
        ...baseGap,
        endGpsPoint: [7, 8],
      });
      expect(points).toEqual([[7, 8]]);
    });

    it('returns an empty array when no GPS points exist', () => {
      const [{ gpsPoints: points }] = periodsFromGap(baseGap);
      expect(points).toEqual([]);
    });
  });

  describe('mergeNearbyPeriods', () => {
    const baseTime = new Date('2026-05-16T15:27:44Z');

    const makeGap = (
      startOffsetSec: number,
      endOffsetSec: number,
      startDist: number,
      endDist: number,
      startGps: [number, number] | null,
      endGps: [number, number] | null
    ): SlowPeriod => {
      const startTime = new Date(baseTime.getTime() + startOffsetSec * 1000);
      const endTime = new Date(baseTime.getTime() + endOffsetSec * 1000);
      const gapDuration = endTime.getTime() - startTime.getTime();
      const gapData: TimestampGap = {
        startTime,
        endTime,
        gapDuration,
        gapDurationMinutes: Math.round(gapDuration / 60_000),
        gapDurationHours: Math.round(gapDuration / 60_000) / 60,
        startDistance: startDist,
        endDistance: endDist,
        startGpsPoint: startGps,
        endGpsPoint: endGps,
      };
      return {
        startTime,
        endTime,
        recordCount: 0,
        startDistance: startDist,
        endDistance: endDist,
        gpsPoints: [startGps, endGps].filter((p): p is [number, number] => p !== null),
        isGap: true,
        gapData,
      };
    };

    const makeSlow = (
      startOffsetSec: number,
      endOffsetSec: number,
      startDist: number,
      endDist: number,
      gpsPoints: [number, number][],
      recordCount = 10
    ): SlowPeriod => ({
      startTime: new Date(baseTime.getTime() + startOffsetSec * 1000),
      endTime: new Date(baseTime.getTime() + endOffsetSec * 1000),
      recordCount,
      startDistance: startDist,
      endDistance: endDist,
      gpsPoints,
    });

    it('returns periods unchanged when mergeDistanceMeters is 0', () => {
      const gap1 = makeGap(0, 510, 250_240, 250_240, [46.84655, 10.50524], [46.84655, 10.50524]);
      const gap2 = makeGap(519, 739, 250_241, 250_241, [46.84656, 10.50525], [46.84658, 10.50529]);

      const result = mergeNearbyPeriods([gap1, gap2], 0);
      expect(result).toHaveLength(2);
    });

    it('merges consecutive recording gaps within distance into one recording gap', () => {
      const gap1 = makeGap(0, 510, 250_240, 250_240, [46.84655, 10.50524], [46.84655, 10.50524]);
      const gap2 = makeGap(519, 739, 250_241, 250_241, [46.84656, 10.50525], [46.84658, 10.50529]);

      const result = mergeNearbyPeriods([gap1, gap2], 100);

      expect(result).toHaveLength(1);
      expect(result[0].isGap).toBe(true);
      expect(result[0].mergedCount).toBe(2);
      expect(result[0].startTime).toEqual(gap1.startTime);
      expect(result[0].endTime).toEqual(gap2.endTime);
      expect(result[0].gapData?.startGpsPoint).toEqual([46.84655, 10.50524]);
      expect(result[0].gapData?.endGpsPoint).toEqual([46.84658, 10.50529]);
    });

    it('bridges across a GPS-glitched period when the following period returns to the same stop', () => {
      // Mirrors Rando_Imperator_MMXXVI.fit café stop (#15-#18):
      // gap1 + gap2 at café, slow3 glitched 1.9km away, gap4 back at café
      const gap1 = makeGap(0, 510, 250_242, 250_242, [46.84655, 10.50524], [46.84653, 10.50525]);
      const gap2 = makeGap(519, 739, 250_244, 250_244, [46.84656, 10.50525], [46.84658, 10.50529]);
      const slow3 = makeSlow(1244, 1896, 250_749, 250_755, [[46.86145, 10.49651], [46.84542, 10.50519]], 650);
      const gap4 = makeGap(1905, 2275, 250_795, 250_797, [46.84575, 10.50535], [46.84634, 10.50537]);

      const result = mergeNearbyPeriods([gap1, gap2, slow3, gap4], 100);

      expect(result).toHaveLength(1);
      expect(result[0].isGap).toBeUndefined();
      expect(result[0].mergedCount).toBe(4);
      expect(result[0].recordCount).toBe(650);
      expect(result[0].gapDurationSeconds).toBe(510 + 220 + 370);
      expect(result[0].startTime).toEqual(gap1.startTime);
      expect(result[0].endTime).toEqual(gap4.endTime);
    });

    it('does not merge stops at the same GPS location after a long loop ride', () => {
      const stop1 = makeGap(0, 300, 10_000, 10_000, [46.84655, 10.50524], [46.84655, 10.50524]);
      const stop2 = makeGap(7200, 7500, 60_000, 60_000, [46.84655, 10.50524], [46.84655, 10.50524]);

      const result = mergeNearbyPeriods([stop1, stop2], 100);

      expect(result).toHaveLength(2);
    });

    it('enforces the 2,000 m route guardrail independently of mergeDistanceMeters', () => {
      const stop1 = makeGap(0, 180, 10_000, 10_000, [46.84655, 10.50524], [46.84655, 10.50524]);
      const stop2 = makeGap(600, 780, 13_000, 13_000, [46.84655, 10.50524], [46.84655, 10.50524]);

      const result = mergeNearbyPeriods([stop1, stop2], 500);

      expect(result).toHaveLength(2);
    });

    it('does not merge periods when FitRecord.distance is missing, but allows genuine zero-distance restarts', () => {
      const recordsWithoutDistance: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), speed: 0.1, positionLat: toSemicircle(46.84655), positionLong: toSemicircle(10.50524) },
        { timestamp: new Date(baseTime.getTime() + 90_000), speed: 0.1, positionLat: toSemicircle(46.84655), positionLong: toSemicircle(10.50524) },
        { timestamp: new Date(baseTime.getTime() + 180_000), speed: 0.1, positionLat: toSemicircle(46.84655), positionLong: toSemicircle(10.50524) },
        { timestamp: new Date(baseTime.getTime() + 185_000), speed: 5.0, positionLat: toSemicircle(46.85), positionLong: toSemicircle(10.51) },
        { timestamp: new Date(baseTime.getTime() + 190_000), speed: 0.1, positionLat: toSemicircle(46.84656), positionLong: toSemicircle(10.50525) },
        { timestamp: new Date(baseTime.getTime() + 280_000), speed: 0.1, positionLat: toSemicircle(46.84656), positionLong: toSemicircle(10.50525) },
        { timestamp: new Date(baseTime.getTime() + 370_000), speed: 0.1, positionLat: toSemicircle(46.84656), positionLong: toSemicircle(10.50525) },
      ];

      expect(findSlowPeriodsWithRanges(recordsWithoutDistance, ['2to5', '5to10'], 120_000, [], 100)).toHaveLength(2);

      const recordsAtZeroDistance = recordsWithoutDistance.map(r => ({ ...r, distance: 0 }));
      const merged = findSlowPeriodsWithRanges(recordsAtZeroDistance, ['2to5', '5to10'], 120_000, [], 100);
      expect(merged).toHaveLength(1);
      expect(merged[0].mergedCount).toBe(2);
    });

    it('preserves summed missing-data duration separately from elapsed span when merging gaps', () => {
      // Two 3-minute gaps separated by 5 minutes of recorded riding within merge radius -> 11m span, 6m missing data
      const gap1 = makeGap(0, 180, 10_000, 10_000, [46.84655, 10.50524], [46.84655, 10.50524]);
      const gap2 = makeGap(480, 660, 10_050, 10_050, [46.84656, 10.50525], [46.84656, 10.50525]);

      const result = mergeNearbyPeriods([gap1, gap2], 100);

      expect(result).toHaveLength(1);
      expect(result[0].isGap).toBe(true);
      expect(result[0].endTime.getTime() - result[0].startTime.getTime()).toBe(660_000);
      expect(result[0].gapDurationSeconds).toBe(360);
      expect(result[0].gapData?.gapDuration).toBe(360_000);
      expect(result[0].gapData?.gapDurationMinutes).toBe(6);
    });

    it('does not invent new periods from sub-threshold slowdowns when merging is enabled', () => {
      // Two 75-second slowdowns (< 2 min each) separated by 5 seconds should not become a new period
      const records: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), speed: 0.1, distance: 100, positionLat: toSemicircle(46.84655), positionLong: toSemicircle(10.50524) },
        { timestamp: new Date(baseTime.getTime() + 75_000), speed: 0.1, distance: 105, positionLat: toSemicircle(46.84656), positionLong: toSemicircle(10.50525) },
        { timestamp: new Date(baseTime.getTime() + 78_000), speed: 2.0, distance: 112, positionLat: toSemicircle(46.84657), positionLong: toSemicircle(10.50526) },
        { timestamp: new Date(baseTime.getTime() + 80_000), speed: 0.1, distance: 115, positionLat: toSemicircle(46.84658), positionLong: toSemicircle(10.50526) },
        { timestamp: new Date(baseTime.getTime() + 155_000), speed: 0.1, distance: 118, positionLat: toSemicircle(46.84659), positionLong: toSemicircle(10.50527) },
      ];

      expect(findSlowPeriodsWithRanges(records, ['2to5'], 120_000, [], 0)).toHaveLength(0);
      expect(findSlowPeriodsWithRanges(records, ['2to5'], 120_000, [], 100)).toHaveLength(0);
    });

    it('merges nearby detected slow periods into a single period matching the combined range', () => {
      // Two 3-minute slow periods at the same stop -> merge into one 6m 10s period (5to10)
      const records: FitRecord[] = [
        { timestamp: new Date(baseTime.getTime()), speed: 0.1, distance: 100, positionLat: toSemicircle(46.84655), positionLong: toSemicircle(10.50524) },
        { timestamp: new Date(baseTime.getTime() + 90_000), speed: 0.1, distance: 102, positionLat: toSemicircle(46.84655), positionLong: toSemicircle(10.50524) },
        { timestamp: new Date(baseTime.getTime() + 180_000), speed: 0.1, distance: 105, positionLat: toSemicircle(46.84656), positionLong: toSemicircle(10.50525) },
        { timestamp: new Date(baseTime.getTime() + 185_000), speed: 2.0, distance: 112, positionLat: toSemicircle(46.84657), positionLong: toSemicircle(10.50526) },
        { timestamp: new Date(baseTime.getTime() + 190_000), speed: 0.1, distance: 115, positionLat: toSemicircle(46.84658), positionLong: toSemicircle(10.50526) },
        { timestamp: new Date(baseTime.getTime() + 280_000), speed: 0.1, distance: 116, positionLat: toSemicircle(46.84658), positionLong: toSemicircle(10.50526) },
        { timestamp: new Date(baseTime.getTime() + 370_000), speed: 0.1, distance: 118, positionLat: toSemicircle(46.84659), positionLong: toSemicircle(10.50527) },
      ];

      expect(findSlowPeriodsWithRanges(records, ['2to5', '5to10'], 120_000, [], 0)).toHaveLength(2);

      const merged = findSlowPeriodsWithRanges(records, ['2to5', '5to10'], 120_000, [], 100);
      expect(merged).toHaveLength(1);
      expect(merged[0].mergedCount).toBe(2);
    });
  });
});
