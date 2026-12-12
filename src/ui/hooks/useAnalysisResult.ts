import { useMemo } from 'react';
import { buildAnalysisResult } from '../../core/analysis';
import { AnalysisResult } from '../../types/analysis';
import { ParsedFileState, TimeRange } from '../../types/app-types';
import { convertGpsCoordinates } from '../../utils/gps-utils';

interface UseAnalysisResultParams {
  parsedFile: ParsedFileState | null;
  selectedRanges: TimeRange[];
  gapThreshold: number;
  mergeDistanceMeters: number;
}

interface UseAnalysisResultReturn {
  analysisResult: AnalysisResult | null;
  analysisError: string | null;
}

export function useAnalysisResult({
  parsedFile,
  selectedRanges,
  gapThreshold,
  mergeDistanceMeters,
}: UseAnalysisResultParams): UseAnalysisResultReturn {
  const activityRoute = useMemo<[number, number][] | undefined>(
    () => (parsedFile ? convertGpsCoordinates(parsedFile.fitData.recordMesgs || []) : undefined),
    [parsedFile]
  );

  return useMemo(() => {
    if (!parsedFile) {
      return { analysisResult: null, analysisError: null };
    }

    try {
      const analysisResult = buildAnalysisResult(
        parsedFile.fitData,
        parsedFile.fileName,
        selectedRanges,
        gapThreshold,
        mergeDistanceMeters,
        activityRoute
      );
      return { analysisResult, analysisError: null };
    } catch (error) {
      console.error('Error building analysis', error);
      return {
        analysisResult: null,
        analysisError: error instanceof Error ? error.message : 'Unknown analysis error',
      };
    }
  }, [parsedFile, selectedRanges, gapThreshold, mergeDistanceMeters, activityRoute]);
}
