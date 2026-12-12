import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { fireEvent, within } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TimeRange } from '../../types/app-types';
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

interface RenderOptions {
  selectedRanges?: TimeRange[];
  gapThreshold?: number;
  mergeDistanceMeters?: number;
  showOverlays?: boolean;
  onToggleRange?: (range: TimeRange) => void;
  onGapThresholdChange?: (value: number) => void;
  onMergeDistanceChange?: (value: number) => void;
  onShowOverlaysChange?: (value: boolean) => void;
}

describe('AnalysisControls', () => {
  let container: HTMLDivElement;
  let root: Root;

  function renderControls(overrides: RenderOptions = {}) {
    const callbacks = {
      onToggleRange: overrides.onToggleRange ?? vi.fn(),
      onGapThresholdChange: overrides.onGapThresholdChange ?? vi.fn(),
      onMergeDistanceChange: overrides.onMergeDistanceChange ?? vi.fn(),
      onShowOverlaysChange: overrides.onShowOverlaysChange ?? vi.fn(),
    };

    act(() => {
      root.render(
        <AnalysisControls
          rangeOptions={RANGE_OPTIONS}
          selectedRanges={overrides.selectedRanges ?? DEFAULT_SELECTED_RANGES}
          onToggleRange={callbacks.onToggleRange}
          gapThreshold={overrides.gapThreshold ?? DEFAULT_GAP_THRESHOLD_MS}
          gapThresholdOptions={GAP_THRESHOLD_OPTIONS}
          onGapThresholdChange={callbacks.onGapThresholdChange}
          mergeDistanceMeters={overrides.mergeDistanceMeters ?? DEFAULT_MERGE_DISTANCE_METERS}
          mergeDistanceOptions={MERGE_DISTANCE_OPTIONS}
          onMergeDistanceChange={callbacks.onMergeDistanceChange}
          showOverlays={overrides.showOverlays ?? true}
          onShowOverlaysChange={callbacks.onShowOverlaysChange}
        />
      );
    });

    return callbacks;
  }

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

  it('renders visibly with Analysis Settings heading and no hidden CSS toggle', () => {
    renderControls();

    const section = container.querySelector('#analysisControls');
    expect(section).toBeInTheDocument();
    expect(section).not.toHaveClass('hidden');
    expect(within(container).getByRole('heading', { name: 'Analysis Settings' })).toBeInTheDocument();
  });

  describe('time-range toggles', () => {
    it('renders every range option and reflects selectedRanges checked state', () => {
      renderControls({ selectedRanges: ['5to10', 'over2hours'] });

      for (const option of RANGE_OPTIONS) {
        const checkbox = within(container).getByLabelText(option.label);
        expect(checkbox).toHaveAttribute('type', 'checkbox');
        if (option.value === '5to10' || option.value === 'over2hours') {
          expect(checkbox).toBeChecked();
        } else {
          expect(checkbox).not.toBeChecked();
        }
      }
    });

    it('invokes onToggleRange when selecting an unchecked range and deselecting a checked range', () => {
      const { onToggleRange } = renderControls({ selectedRanges: ['2to5', '10to30'] });

      act(() => {
        // Deselect a currently checked range
        fireEvent.click(within(container).getByLabelText('2-5 minutes'));
        // Select a currently unchecked range
        fireEvent.click(within(container).getByLabelText('1-2 hours'));
      });

      expect(onToggleRange).toHaveBeenCalledTimes(2);
      expect(onToggleRange).toHaveBeenNthCalledWith(1, '2to5');
      expect(onToggleRange).toHaveBeenNthCalledWith(2, '1to2hours');
    });

    it('updates checkbox checked state when selectedRanges prop changes', () => {
      renderControls({ selectedRanges: [] });
      expect(within(container).getByLabelText('10-30 minutes')).not.toBeChecked();

      renderControls({ selectedRanges: ['10to30', '30to60'] });
      expect(within(container).getByLabelText('10-30 minutes')).toBeChecked();
      expect(within(container).getByLabelText('30-60 minutes')).toBeChecked();
      expect(within(container).getByLabelText('2-5 minutes')).not.toBeChecked();
    });
  });

  describe('gap threshold select', () => {
    it('renders all gap threshold options with the active threshold selected', () => {
      renderControls({ gapThreshold: 180000 });

      const select = within(container).getByLabelText('Recording Gap threshold') as HTMLSelectElement;
      expect(select.value).toBe('180000');
      expect(Array.from(select.options).map(o => ({ value: Number(o.value), label: o.text }))).toEqual(
        GAP_THRESHOLD_OPTIONS
      );
    });

    it('parses the chosen option value to a number and calls onGapThresholdChange', () => {
      const { onGapThresholdChange } = renderControls({ gapThreshold: 120000 });
      const select = within(container).getByLabelText('Recording Gap threshold');

      act(() => {
        fireEvent.change(select, { target: { value: '300000' } });
        fireEvent.change(select, { target: { value: '60000' } });
      });

      expect(onGapThresholdChange).toHaveBeenCalledTimes(2);
      expect(onGapThresholdChange).toHaveBeenNthCalledWith(1, 300000);
      expect(onGapThresholdChange).toHaveBeenNthCalledWith(2, 60000);
    });

    it('reflects updated gapThreshold prop on re-render', () => {
      renderControls({ gapThreshold: 120000 });
      const select = within(container).getByLabelText('Recording Gap threshold') as HTMLSelectElement;
      expect(select.value).toBe('120000');

      renderControls({ gapThreshold: 600000 });
      expect(select.value).toBe('600000');
    });
  });

  describe('merge distance select', () => {
    it('renders all merge distance options with the active distance selected', () => {
      renderControls({ mergeDistanceMeters: 100 });

      const select = within(container).getByLabelText('Merge nearby stops distance') as HTMLSelectElement;
      expect(select.value).toBe('100');
      expect(Array.from(select.options).map(o => ({ value: Number(o.value), label: o.text }))).toEqual(
        MERGE_DISTANCE_OPTIONS
      );
    });

    it('parses the chosen option value to a number (including 0 for Off) and calls onMergeDistanceChange', () => {
      const { onMergeDistanceChange } = renderControls({ mergeDistanceMeters: 100 });
      const select = within(container).getByLabelText('Merge nearby stops distance');

      act(() => {
        fireEvent.change(select, { target: { value: '250' } });
        fireEvent.change(select, { target: { value: '0' } });
      });

      expect(onMergeDistanceChange).toHaveBeenCalledTimes(2);
      expect(onMergeDistanceChange).toHaveBeenNthCalledWith(1, 250);
      expect(onMergeDistanceChange).toHaveBeenNthCalledWith(2, 0);
    });

    it('reflects updated mergeDistanceMeters prop on re-render', () => {
      renderControls({ mergeDistanceMeters: 100 });
      const select = within(container).getByLabelText('Merge nearby stops distance') as HTMLSelectElement;
      expect(select.value).toBe('100');

      renderControls({ mergeDistanceMeters: 500 });
      expect(select.value).toBe('500');
    });
  });

  describe('show overlays checkbox', () => {
    it('calls onShowOverlaysChange(false) when toggling off from checked state', () => {
      const { onShowOverlaysChange } = renderControls({ showOverlays: true });
      const checkbox = within(container).getByLabelText(/show slow periods and gaps on main activity map/i);

      expect(checkbox).toBeChecked();

      act(() => {
        fireEvent.click(checkbox);
      });

      expect(onShowOverlaysChange).toHaveBeenCalledTimes(1);
      expect(onShowOverlaysChange).toHaveBeenCalledWith(false);
    });

    it('calls onShowOverlaysChange(true) when toggling on from unchecked state', () => {
      const { onShowOverlaysChange } = renderControls({ showOverlays: false });
      const checkbox = within(container).getByLabelText(/show slow periods and gaps on main activity map/i);

      expect(checkbox).not.toBeChecked();

      act(() => {
        fireEvent.click(checkbox);
      });

      expect(onShowOverlaysChange).toHaveBeenCalledTimes(1);
      expect(onShowOverlaysChange).toHaveBeenCalledWith(true);
    });
  });
});
