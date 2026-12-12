import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadCsv, escapeCsvValue, generateCsvExport } from './csv-export';
import type { AnalysisResult } from '../types/analysis';
import type { SlowPeriod, TimestampGap } from '../types/app-types';

const EXPECTED_HEADER =
  'type,start_time,end_time,duration_seconds,duration,start_distance_km,end_distance_km,start_lat,start_lng,end_lat,end_lng,google_maps_url,street_view_url';

const faffPeriod: SlowPeriod = {
  startTime: new Date('2024-01-01T10:00:00Z'),
  endTime: new Date('2024-01-01T10:05:30Z'),
  recordCount: 330,
  startDistance: 12345,
  endDistance: 12400,
  gpsPoints: [
    [51.5, -0.1],
    [51.6, -0.2],
  ],
};

function createGapPeriod(gapOverrides: Partial<TimestampGap> = {}): SlowPeriod {
  const startTime = new Date('2024-01-01T11:00:00Z');
  const endTime = new Date('2024-01-01T11:15:00Z');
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
      startGpsPoint: [51.7, -0.3],
      endGpsPoint: [51.8, -0.4],
      ...gapOverrides,
    },
  };
}

const toResult = (slowPeriods: SlowPeriod[]) => ({ slowPeriods }) as AnalysisResult;

describe('escapeCsvValue', () => {
  it('returns plain values unchanged', () => {
    expect(escapeCsvValue('Faff Period')).toBe('Faff Period');
    expect(escapeCsvValue('12.345')).toBe('12.345');
    expect(escapeCsvValue('')).toBe('');
  });

  it('quotes values containing commas', () => {
    expect(escapeCsvValue('51.5,-0.1')).toBe('"51.5,-0.1"');
  });

  it('quotes values containing double quotes and doubles internal quotes', () => {
    expect(escapeCsvValue('Stop "Cafe"')).toBe('"Stop ""Cafe"""');
  });

  it('quotes values containing newlines', () => {
    expect(escapeCsvValue('line1\nline2')).toBe('"line1\nline2"');
  });

  it('escapes values combining commas, quotes, and newlines', () => {
    expect(escapeCsvValue('Note: "a, b"\nnext')).toBe('"Note: ""a, b""\nnext"');
  });
});

describe('generateCsvExport', () => {
  it('returns header-only CSV when slowPeriods is empty', () => {
    const csv = generateCsvExport(toResult([]));
    expect(csv).toBe(EXPECTED_HEADER);
    expect(csv.split('\n')).toHaveLength(1);
  });

  it('writes duration and Google Maps links for a faff period', () => {
    const [header, row] = generateCsvExport(toResult([faffPeriod])).split('\n');
    expect(header).toBe(EXPECTED_HEADER);
    // URLs contain commas, so the CSV quotes them
    expect(row).toBe(
      [
        'Faff Period,2024-01-01T10:00:00.000Z,2024-01-01T10:05:30.000Z,330,5m 30s,12.345,12.400,51.5,-0.1,51.6,-0.2',
        '"https://www.google.com/maps?q=51.5,-0.1"',
        '"https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.5,-0.1"',
      ].join(',')
    );
  });

  it('reuses the single GPS point for both start and end coordinates on a 1-point faff period', () => {
    const [, row] = generateCsvExport(
      toResult([{ ...faffPeriod, gpsPoints: [[51.5, -0.1]] }])
    ).split('\n');

    expect(row).toBe(
      [
        'Faff Period,2024-01-01T10:00:00.000Z,2024-01-01T10:05:30.000Z,330,5m 30s,12.345,12.400,51.5,-0.1,51.5,-0.1',
        '"https://www.google.com/maps?q=51.5,-0.1"',
        '"https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.5,-0.1"',
      ].join(',')
    );
  });

  it('leaves location columns empty when a faff period has no GPS', () => {
    const [, row] = generateCsvExport(toResult([{ ...faffPeriod, gpsPoints: [] }])).split('\n');
    expect(row).toBe(
      'Faff Period,2024-01-01T10:00:00.000Z,2024-01-01T10:05:30.000Z,330,5m 30s,12.345,12.400,,,,,,'
    );
  });

  it('writes a recording gap row with both start and end GPS coordinates', () => {
    const [, row] = generateCsvExport(toResult([createGapPeriod()])).split('\n');
    expect(row).toBe(
      [
        'Recording Gap,2024-01-01T11:00:00.000Z,2024-01-01T11:15:00.000Z,900,15m 0s,20.500,21.250,51.7,-0.3,51.8,-0.4',
        '"https://www.google.com/maps?q=51.7,-0.3"',
        '"https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.7,-0.3"',
      ].join(',')
    );
  });

  it('handles a recording gap with only startGpsPoint populated', () => {
    const [, row] = generateCsvExport(
      toResult([createGapPeriod({ endGpsPoint: null })])
    ).split('\n');

    expect(row).toBe(
      [
        'Recording Gap,2024-01-01T11:00:00.000Z,2024-01-01T11:15:00.000Z,900,15m 0s,20.500,21.250,51.7,-0.3,,',
        '"https://www.google.com/maps?q=51.7,-0.3"',
        '"https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.7,-0.3"',
      ].join(',')
    );
  });

  it('handles a recording gap with only endGpsPoint populated and omits map links', () => {
    const [, row] = generateCsvExport(
      toResult([createGapPeriod({ startGpsPoint: null })])
    ).split('\n');

    expect(row).toBe(
      'Recording Gap,2024-01-01T11:00:00.000Z,2024-01-01T11:15:00.000Z,900,15m 0s,20.500,21.250,,,51.8,-0.4,,'
    );
  });

  it('leaves location columns empty for a recording gap with no GPS coordinates', () => {
    const [, row] = generateCsvExport(
      toResult([createGapPeriod({ startGpsPoint: null, endGpsPoint: null })])
    ).split('\n');

    expect(row).toBe(
      'Recording Gap,2024-01-01T11:00:00.000Z,2024-01-01T11:15:00.000Z,900,15m 0s,20.500,21.250,,,,,,'
    );
  });

  it('preserves row ordering for mixed faff periods and recording gaps', () => {
    const lines = generateCsvExport(toResult([faffPeriod, createGapPeriod()])).split('\n');

    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(EXPECTED_HEADER);
    expect(lines[1]).toMatch(/^Faff Period,/);
    expect(lines[2]).toMatch(/^Recording Gap,/);
  });
});

function readBlobAsText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe('downloadCsv', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a UTF-8 CSV blob, triggers a hidden anchor download, cleans up the DOM, and revokes the URL', async () => {
    let capturedBlob: Blob | null = null;
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockImplementation((obj: Blob | MediaSource) => {
      capturedBlob = obj instanceof Blob ? obj : null;
      return 'blob:http://localhost/faff-export-123';
    });
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    let clickedAnchorSnapshot: {
      href: string;
      download: string;
      display: string;
      isConnected: boolean;
    } | null = null;

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedAnchorSnapshot = {
          href: this.href,
          download: this.download,
          display: this.style.display,
          isConnected: document.body.contains(this),
        };
      });

    const csvContent = `${EXPECTED_HEADER}\nFaff Period,2024-01-01T10:00:00.000Z`;
    downloadCsv('ride_faff_export.csv', csvContent);

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(capturedBlob).toBeInstanceOf(Blob);
    expect(capturedBlob!.type).toBe('text/csv;charset=utf-8;');
    expect(await readBlobAsText(capturedBlob!)).toBe(csvContent);

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(clickedAnchorSnapshot).toEqual({
      href: 'blob:http://localhost/faff-export-123',
      download: 'ride_faff_export.csv',
      display: 'none',
      isConnected: true,
    });

    // Anchor must be removed from DOM and object URL revoked after click
    expect(document.body.querySelector('a')).toBeNull();
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/faff-export-123');
  });
});
