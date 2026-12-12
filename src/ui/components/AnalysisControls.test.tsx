import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { fireEvent, within } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_GAP_THRESHOLD_MS,
  DEFAULT_MERGE_DISTANCE_METERS,
  DEFAULT_SELECTED_RANGES,
  GAP_THRESHOLD_OPTIONS,
  MERGE_DISTANCE_OPTIONS,
  TIME_RANGES,
} from '../../utils/constants';
import { AnalysisControls, RangeOption } from './AnalysisControls';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const RANGE_OPTIONS: RangeOption[] = TIME_RANGES.map(({ id, label }) => ({
  value: id,
  label,
}));

describe('AnalysisControls', () => {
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
  });

  it('renders visibly without an isVisible prop or hidden CSS toggle', () => {
    const onToggleRange = vi.fn();
    const onGapThresholdChange = vi.fn();
    const onMergeDistanceChange = vi.fn();
    const onShowOverlaysChange = vi.fn();

    act(() => {
      root.render(
        <AnalysisControls
          rangeOptions={RANGE_OPTIONS}
          selectedRanges={DEFAULT_SELECTED_RANGES}
          onToggleRange={onToggleRange}
          gapThreshold={DEFAULT_GAP_THRESHOLD_MS}
          gapThresholdOptions={GAP_THRESHOLD_OPTIONS}
          onGapThresholdChange={onGapThresholdChange}
          mergeDistanceMeters={DEFAULT_MERGE_DISTANCE_METERS}
          mergeDistanceOptions={MERGE_DISTANCE_OPTIONS}
          onMergeDistanceChange={onMergeDistanceChange}
          showOverlays={true}
          onShowOverlaysChange={onShowOverlaysChange}
        />
      );
    });

    const section = container.querySelector('#analysisControls');
    expect(section).toBeInTheDocument();
    expect(section).not.toHaveClass('hidden');

    act(() => {
      fireEvent.click(within(container).getByLabelText('2-5 minutes'));
      fireEvent.change(within(container).getByLabelText('Recording Gap threshold'), {
        target: { value: '300000' },
      });
      fireEvent.change(within(container).getByLabelText('Merge nearby stops distance'), {
        target: { value: '250' },
      });
      fireEvent.click(within(container).getByLabelText(/show slow periods and gaps/i));
    });

    expect(onToggleRange).toHaveBeenCalledWith('2to5');
    expect(onGapThresholdChange).toHaveBeenCalledWith(300000);
    expect(onMergeDistanceChange).toHaveBeenCalledWith(250);
    expect(onShowOverlaysChange).toHaveBeenCalledWith(false);
  });
});
