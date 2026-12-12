import type { ReactElement } from 'react';
import { AnalysisResult } from '../../types/analysis';
import { PeriodCard } from './PeriodCard';

interface SlowPeriodListProps {
  analysisResult: AnalysisResult;
}

export function SlowPeriodList({ analysisResult }: SlowPeriodListProps): ReactElement | null {
  if (analysisResult.slowPeriods.length === 0) {
    return null;
  }

  return (
    <div>
      {analysisResult.slowPeriods.map((period, index) => (
        <PeriodCard key={`miniMap${index}`} period={period} index={index} />
      ))}
    </div>
  );
}
