import { useMemo } from 'react';
import { buildAnalysisResult } from '../../core/analysis';
import { AnalysisResult } from '../../types/analysis';
import { ParsedFileState, TimeRange } from '../../types/app-types';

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
        mergeDistanceMeters
      );
      return { analysisResult, analysisError: null };
    } catch (error) {
      console.error('Error building analysis', error);
      return {
        analysisResult: null,
        analysisError: error instanceof Error ? error.message : 'Unknown analysis error',
      };
    }
  }, [parsedFile, selectedRanges, gapThreshold, mergeDistanceMeters]);
}
