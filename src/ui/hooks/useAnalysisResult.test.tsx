import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GAP_THRESHOLD_MS, DEFAULT_MERGE_DISTANCE_METERS, DEFAULT_SELECTED_RANGES } from '../../utils/constants';
import { ParsedFileState, TimeRange } from '../../types/app-types';
import * as analysisModule from '../../core/analysis';
import { useAnalysisResult } from './useAnalysisResult';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface HarnessProps {
  parsedFile: ParsedFileState | null;
  selectedRanges?: TimeRange[];
  gapThreshold?: number;
  mergeDistanceMeters?: number;
  onRender: (value: ReturnType<typeof useAnalysisResult>) => void;
}

function Harness({
  parsedFile,
  selectedRanges = DEFAULT_SELECTED_RANGES,
  gapThreshold = DEFAULT_GAP_THRESHOLD_MS,
  mergeDistanceMeters = DEFAULT_MERGE_DISTANCE_METERS,
  onRender,
}: HarnessProps) {
  const result = useAnalysisResult({
    parsedFile,
    selectedRanges,
    gapThreshold,
    mergeDistanceMeters,
  });
  onRender(result);
  return null;
}

describe('useAnalysisResult', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('returns null result and null error when parsedFile is null', () => {
    const renders: ReturnType<typeof useAnalysisResult>[] = [];

    act(() => {
      root.render(<Harness parsedFile={null} onRender={r => renders.push(r)} />);
    });

    expect(renders).toHaveLength(1);
    expect(renders[0]).toEqual({ analysisResult: null, analysisError: null });
  });

  it('computes analysisResult synchronously on the first render without cascading state updates', () => {
    const renders: ReturnType<typeof useAnalysisResult>[] = [];
    const parsedFile: ParsedFileState = {
      fileName: 'ride.fit',
      fitData: {
        sessionMesgs: [],
        recordMesgs: [
          { timestamp: new Date('2025-01-01T10:00:00Z'), speed: 5 },
          { timestamp: new Date('2025-01-01T10:01:00Z'), speed: 5 },
        ],
      },
    };

    act(() => {
      root.render(<Harness parsedFile={parsedFile} onRender={r => renders.push(r)} />);
    });

    // With useMemo (instead of useEffect + setState), the result is ready on render 1 with no extra re-render
    expect(renders).toHaveLength(1);
    expect(renders[0].analysisError).toBeNull();
    expect(renders[0].analysisResult?.fileName).toBe('ride.fit');
  });

  it('returns analysisError when buildAnalysisResult throws', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(analysisModule, 'buildAnalysisResult').mockImplementation(() => {
      throw new Error('Corrupted records');
    });

    const renders: ReturnType<typeof useAnalysisResult>[] = [];
    const parsedFile: ParsedFileState = {
      fileName: 'broken.fit',
      fitData: { recordMesgs: [] },
    };

    act(() => {
      root.render(<Harness parsedFile={parsedFile} onRender={r => renders.push(r)} />);
    });

    expect(renders).toHaveLength(1);
    expect(renders[0]).toEqual({
      analysisResult: null,
      analysisError: 'Corrupted records',
    });
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('keeps the same activityRoute reference when analysis controls change for the same parsedFile', () => {
    const renders: ReturnType<typeof useAnalysisResult>[] = [];
    const degToSemicircles = (deg: number) => Math.round((deg * 2 ** 31) / 180);
    const parsedFile: ParsedFileState = {
      fileName: 'ride.fit',
      fitData: {
        sessionMesgs: [],
        recordMesgs: [
          {
            timestamp: new Date('2025-01-01T10:00:00Z'),
            speed: 5,
            positionLat: degToSemicircles(51.5),
            positionLong: degToSemicircles(-0.1),
          },
          {
            timestamp: new Date('2025-01-01T10:05:00Z'),
            speed: 0.2,
            positionLat: degToSemicircles(51.501),
            positionLong: degToSemicircles(-0.101),
          },
        ],
      },
    };

    act(() => {
      root.render(
        <Harness
          parsedFile={parsedFile}
          mergeDistanceMeters={100}
          gapThreshold={120000}
          selectedRanges={DEFAULT_SELECTED_RANGES}
          onRender={r => renders.push(r)}
        />
      );
    });

    const initialRoute = renders[0].analysisResult?.activityRoute;
    expect(initialRoute).toHaveLength(2);

    act(() => {
      root.render(
        <Harness
          parsedFile={parsedFile}
          mergeDistanceMeters={250}
          gapThreshold={300000}
          selectedRanges={['2to5']}
          onRender={r => renders.push(r)}
        />
      );
    });

    expect(renders).toHaveLength(2);
    expect(renders[1].analysisResult?.activityRoute).toBe(initialRoute);
  });
});
