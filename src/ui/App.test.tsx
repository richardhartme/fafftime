import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { fireEvent, within } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FitData } from '../types/app-types';
import { GITHUB_REPO_URL } from '../utils/constants';
import { decodeFitFile } from '../core/fit-parser';
import { trackExampleFileLoaded, trackFitFileParsed } from '../utils/analytics';
import App from './App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../core/fit-parser', async () => {
  const actual = await vi.importActual<typeof import('../core/fit-parser')>('../core/fit-parser');
  return {
    ...actual,
    decodeFitFile: vi.fn(),
  };
});

vi.mock('../utils/analytics', () => ({
  trackFitFileParsed: vi.fn(),
  trackExampleFileLoaded: vi.fn(),
}));

vi.mock('./hooks/useMapManager', () => ({
  useMapManager: vi.fn(),
}));

const mockedDecodeFitFile = vi.mocked(decodeFitFile);
const mockedTrackFitFileParsed = vi.mocked(trackFitFileParsed);
const mockedTrackExampleFileLoaded = vi.mocked(trackExampleFileLoaded);

function createSampleFitData(): FitData {
  return {
    sessionMesgs: [
      {
        startTime: new Date('2025-01-01T10:00:00Z'),
        totalElapsedTime: 3600,
        totalTimerTime: 3500,
        totalDistance: 25000,
      },
    ],
    recordMesgs: [
      {
        timestamp: new Date('2025-01-01T10:00:00Z'),
        speed: 6,
        distance: 0,
      },
      {
        timestamp: new Date('2025-01-01T11:00:00Z'),
        speed: 6,
        distance: 25000,
      },
    ],
  };
}

function selectFileOnInput(input: HTMLInputElement, file: File): void {
  Object.defineProperty(input, 'files', {
    value: [file],
    configurable: true,
  });
  fireEvent.change(input);
}

describe('App', () => {
  let container: HTMLDivElement;
  let root: Root;
  let scrollToSpy: ReturnType<typeof vi.fn>;
  let alertSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    scrollToSpy = vi.fn();
    alertSpy = vi.fn();
    Object.defineProperty(window, 'scrollTo', { value: scrollToSpy, configurable: true, writable: true });
    Object.defineProperty(window, 'alert', { value: alertSpy, configurable: true, writable: true });
    vi.clearAllMocks();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('renders HeroSection initially without analysis controls or map container', () => {
    act(() => {
      root.render(<App />);
    });

    expect(within(container).getByText(/find your/i)).toBeInTheDocument();
    expect(container.querySelector('#analysisControls')).not.toBeInTheDocument();
    expect(container.querySelector('#mapContainer')).not.toBeInTheDocument();
  });

  it('shows inline error banner on HeroSection instead of window.alert when a non-.fit file is selected', async () => {
    act(() => {
      root.render(<App />);
    });

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const badFile = new File(['hello'], 'ride.gpx', { type: 'application/gpx+xml' });

    await act(async () => {
      selectFileOnInput(fileInput, badFile);
    });

    expect(alertSpy).not.toHaveBeenCalled();
    expect(within(container).getByRole('alert')).toHaveTextContent('Please select a .fit file');
    expect(within(container).getByText(/find your/i)).toBeInTheDocument();
  });

  it('passes real isLoading state to HeroSection while decoding and transitions to analysis view on success', async () => {
    let resolveDecode!: (data: FitData) => void;
    mockedDecodeFitFile.mockImplementation(
      () =>
        new Promise<FitData>(resolve => {
          resolveDecode = resolve;
        })
    );

    act(() => {
      root.render(<App />);
    });

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const fitFile = new File([new Uint8Array([1, 2, 3])], 'ride.fit', { type: 'application/octet-stream' });

    act(() => {
      selectFileOnInput(fileInput, fitFile);
    });

    // While loading on the landing page, HeroSection receives real isLoading=true
    expect(within(container).getByRole('button', { name: /analysing\.\.\./i })).toBeDisabled();
    expect(within(container).getByRole('button', { name: /view example analysis/i })).toBeDisabled();

    await act(async () => {
      resolveDecode(createSampleFitData());
    });

    expect(within(container).getByText('Activity Summary')).toBeInTheDocument();
    expect(container.querySelector('#analysisControls')).toBeInTheDocument();
    expect(container.querySelector('#mapContainer')).toBeInTheDocument();
    const activityMap = container.querySelector('#activity-map');
    expect(activityMap).toBeInTheDocument();
    expect(activityMap).toHaveClass('isolate');
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(mockedTrackFitFileParsed).toHaveBeenCalledTimes(1);
  });

  it('shows inline error banner on HeroSection when example file loading fails', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      })
    );

    act(() => {
      root.render(<App />);
    });

    await act(async () => {
      fireEvent.click(within(container).getByRole('button', { name: /view example analysis/i }));
    });

    expect(mockedTrackExampleFileLoaded).toHaveBeenCalledTimes(1);
    expect(within(container).getByRole('alert')).toHaveTextContent('Failed to load example file: 500');
    expect(within(container).getByText(/find your/i)).toBeInTheDocument();
    expect(consoleErrorSpy).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('loads the example FIT file through the shared loading flow', async () => {
    mockedDecodeFitFile.mockResolvedValue(createSampleFitData());
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      })
    );

    act(() => {
      root.render(<App />);
    });

    await act(async () => {
      fireEvent.click(within(container).getByRole('button', { name: /view example analysis/i }));
    });

    expect(mockedTrackExampleFileLoaded).toHaveBeenCalledTimes(1);
    expect(mockedTrackFitFileParsed).toHaveBeenCalledTimes(1);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(within(container).getByText('GreatBritishEscapades2025.fit')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('shows inline error in analysis view for non-.fit files and clears error when clicking logo to return home', async () => {
    mockedDecodeFitFile.mockResolvedValue(createSampleFitData());

    act(() => {
      root.render(<App />);
    });

    const heroFileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      selectFileOnInput(heroFileInput, new File([new Uint8Array([1])], 'ride.fit'));
    });

    // Open dropzone in analysis sidebar and drop a non-.fit file
    act(() => {
      fireEvent.click(within(container).getByRole('button', { name: /analyse another fit file/i }));
    });

    const sidebarFileInput = container.querySelector('#fit-file') as HTMLInputElement;
    await act(async () => {
      selectFileOnInput(sidebarFileInput, new File(['bad'], 'notes.txt'));
    });

    expect(alertSpy).not.toHaveBeenCalled();
    expect(within(container).getByRole('alert')).toHaveTextContent('Please select a .fit file');

    // Clicking logo returns to HeroSection and clears the stale fileError
    act(() => {
      fireEvent.click(within(container).getByRole('button', { name: /fafftime/i }));
    });

    expect(within(container).getByText(/find your/i)).toBeInTheDocument();
    expect(within(container).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders only FileSummary when a decoded FIT file contains zero records', async () => {
    mockedDecodeFitFile.mockResolvedValue({
      sessionMesgs: [],
      recordMesgs: [],
    });

    act(() => {
      root.render(<App />);
    });

    const heroFileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      selectFileOnInput(heroFileInput, new File([new Uint8Array([1])], 'empty.fit'));
    });

    expect(within(container).getByText('File Summary')).toBeInTheDocument();
    expect(within(container).queryByText('Activity Summary')).not.toBeInTheDocument();
    expect(container.querySelector('#mapContainer')).not.toBeInTheDocument();
  });

  it('shows inline error banner on HeroSection when initial FIT file decoding fails', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockedDecodeFitFile.mockRejectedValue(new Error('Invalid FIT header'));

    act(() => {
      root.render(<App />);
    });

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      selectFileOnInput(fileInput, new File([new Uint8Array([0])], 'corrupt.fit'));
    });

    expect(within(container).getByRole('alert')).toHaveTextContent('Invalid FIT header');
    expect(within(container).getByText(/find your/i)).toBeInTheDocument();
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('uses the shared GitHub repository URL across HeroSection, AnalysisHeader, and SidebarFooterCard', async () => {
    mockedDecodeFitFile.mockResolvedValue(createSampleFitData());

    act(() => {
      root.render(<App />);
    });

    const heroGithubLink = within(container).getByRole('link', { name: /github/i });
    expect(heroGithubLink).toHaveAttribute('href', GITHUB_REPO_URL);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      selectFileOnInput(fileInput, new File([new Uint8Array([1])], 'ride.fit'));
    });

    const analysisGithubLinks = within(container).getAllByRole('link', { name: /github/i });
    expect(analysisGithubLinks).toHaveLength(2);
    for (const link of analysisGithubLinks) {
      expect(link).toHaveAttribute('href', GITHUB_REPO_URL);
    }
  });

  it('shows the loading spinner banner when loading a new file from the analysis view', async () => {
    mockedDecodeFitFile.mockResolvedValueOnce(createSampleFitData());

    act(() => {
      root.render(<App />);
    });

    const heroFileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      selectFileOnInput(heroFileInput, new File([new Uint8Array([1])], 'first.fit'));
    });

    let resolveSecond!: (data: FitData) => void;
    mockedDecodeFitFile.mockImplementationOnce(
      () =>
        new Promise<FitData>(resolve => {
          resolveSecond = resolve;
        })
    );

    act(() => {
      fireEvent.click(within(container).getByRole('button', { name: /analyse another fit file/i }));
    });

    const sidebarFileInput = container.querySelector('#fit-file') as HTMLInputElement;
    act(() => {
      selectFileOnInput(sidebarFileInput, new File([new Uint8Array([2])], 'second.fit'));
    });

    expect(within(container).getByText('Analysing your FIT file...')).toBeInTheDocument();

    await act(async () => {
      resolveSecond(createSampleFitData());
    });

    expect(within(container).queryByText('Analysing your FIT file...')).not.toBeInTheDocument();
    expect(within(container).getByText('second.fit')).toBeInTheDocument();
  });
});
