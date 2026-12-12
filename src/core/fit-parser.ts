// =============================================================================
// FIT FILE PARSING LOGIC
// =============================================================================

import {
  Decoder,
  Stream,
  Utils,
  type FitMessages,
  type RecordMesg,
  type SessionMesg,
  type Types,
} from '@garmin/fitsdk';
import { FitData, FitSession, FitRecord, ActivityTimes } from '../types/app-types';

/**
 * Decodes a FIT file and returns the parsed data
 */
export async function decodeFitFile(file: File): Promise<FitData> {
  const arrayBuffer = await file.arrayBuffer();
  const fileStream = Stream.fromByteArray(new Uint8Array(arrayBuffer));
  const fileDecoder = new Decoder(fileStream);
  const { messages, errors: fitErrors } = fileDecoder.read();

  if (fitErrors.length > 0) {
    console.warn('FIT parsing errors:', fitErrors);
  }

  return normalizeFitMessages(messages);
}

/**
 * Extracts basic activity timing and distance information from sessions and records
 */
export function extractActivityTimes(sessions: FitSession[], records: FitRecord[]): ActivityTimes {
  let startTime: Date | null = null;
  let endTime: Date | null = null;
  let movingTime: number | null = null;
  let totalDistance: number | null = null;

  if (sessions.length > 0) {
    const session = sessions[0];
    startTime = session.startTime ?? null;
    movingTime = typeof session.totalTimerTime === 'number' ? session.totalTimerTime : null;
    totalDistance = typeof session.totalDistance === 'number' ? session.totalDistance : null;

    if (startTime && typeof session.totalElapsedTime === 'number') {
      endTime = new Date(startTime.getTime() + (session.totalElapsedTime * 1000));
    }
  }

  // Record timestamps, when present, override the session-derived times
  const firstTimestamp = records.find(record => record.timestamp)?.timestamp;
  const lastTimestamp = findLastTimestamp(records);

  if (firstTimestamp) {
    startTime = firstTimestamp;
  }

  if (lastTimestamp) {
    endTime = lastTimestamp;
  }

  return { startTime, endTime, movingTime, totalDistance };
}

function normalizeFitMessages(messages: FitMessages): FitData {
  const fitData: FitData = {};

  if (messages.sessionMesgs !== undefined) {
    fitData.sessionMesgs = messages.sessionMesgs.map(normalizeSession);
  }

  if (messages.recordMesgs !== undefined) {
    fitData.recordMesgs = messages.recordMesgs.map(normalizeRecord);
  }

  return fitData;
}

function normalizeSession(session: SessionMesg): FitSession {
  const normalized: FitSession = {};
  const startTime = normalizeDateTime(session.startTime);

  if (startTime !== undefined) {
    normalized.startTime = startTime;
  }
  if (session.totalTimerTime !== undefined) {
    normalized.totalTimerTime = session.totalTimerTime;
  }
  if (session.totalElapsedTime !== undefined) {
    normalized.totalElapsedTime = session.totalElapsedTime;
  }
  if (session.totalDistance !== undefined) {
    normalized.totalDistance = session.totalDistance;
  }

  return normalized;
}

function normalizeRecord(record: RecordMesg): FitRecord {
  const normalized: FitRecord = {};
  const timestamp = normalizeDateTime(record.timestamp);

  if (timestamp !== undefined) {
    normalized.timestamp = timestamp;
  }
  if (record.speed !== undefined) {
    normalized.speed = record.speed;
  }
  if (record.enhancedSpeed !== undefined) {
    normalized.enhancedSpeed = record.enhancedSpeed;
  }
  if (record.distance !== undefined) {
    normalized.distance = record.distance;
  }
  if (record.positionLat !== undefined) {
    normalized.positionLat = record.positionLat;
  }
  if (record.positionLong !== undefined) {
    normalized.positionLong = record.positionLong;
  }

  return normalized;
}

function normalizeDateTime(value: Types.DateTime | undefined): Date | undefined {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Utils.convertDateTimeToDate(value);
  }
  return undefined;
}

function findLastTimestamp(records: FitRecord[]): Date | undefined {
  for (let i = records.length - 1; i >= 0; i--) {
    const { timestamp } = records[i];
    if (timestamp) {
      return timestamp;
    }
  }
  return undefined;
}
