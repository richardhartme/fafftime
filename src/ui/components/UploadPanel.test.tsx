import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { fireEvent, within } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ParsedFileState } from '../../types/app-types';
import { UploadPanel } from './UploadPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('UploadPanel', () => {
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

  it('shows the dropzone when no file is loaded', () => {
    act(() => {
      root.render(
        <UploadPanel
          parsedFile={null}
          onFileSelected={vi.fn()}
          onExampleLoad={vi.fn()}
          isLoading={false}
        />
      );
    });

    expect(within(container).getByText('Drop your FIT file here')).toBeInTheDocument();
  });

  it('shows the loaded file card, opens dropzone on button click, and closes automatically when a new file loads', () => {
    const fileA: ParsedFileState = { fileName: 'first-ride.fit', fitData: {} };
    const fileB: ParsedFileState = { fileName: 'second-ride.fit', fitData: {} };
    const onFileSelected = vi.fn();
    const onExampleLoad = vi.fn();

    act(() => {
      root.render(
        <UploadPanel
          parsedFile={fileA}
          onFileSelected={onFileSelected}
          onExampleLoad={onExampleLoad}
          isLoading={false}
        />
      );
    });

    expect(within(container).getByText('Loaded FIT File')).toBeInTheDocument();
    expect(within(container).getByText('first-ride.fit')).toBeInTheDocument();

    act(() => {
      fireEvent.click(within(container).getByRole('button', { name: /analyse another fit file/i }));
    });

    expect(within(container).getByText('Drop your FIT file here')).toBeInTheDocument();

    // Re-rendering with the same parsedFile keeps dropzone open (e.g. after a failed upload)
    act(() => {
      root.render(
        <UploadPanel
          parsedFile={fileA}
          onFileSelected={onFileSelected}
          onExampleLoad={onExampleLoad}
          isLoading={false}
        />
      );
    });

    expect(within(container).getByText('Drop your FIT file here')).toBeInTheDocument();

    // Re-rendering with a new parsedFile automatically closes the dropzone
    act(() => {
      root.render(
        <UploadPanel
          parsedFile={fileB}
          onFileSelected={onFileSelected}
          onExampleLoad={onExampleLoad}
          isLoading={false}
        />
      );
    });

    expect(within(container).getByText('Loaded FIT File')).toBeInTheDocument();
    expect(within(container).getByText('second-ride.fit')).toBeInTheDocument();
  });
});
