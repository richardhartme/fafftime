import { type ReactElement, useCallback, useRef, useState } from 'react';
import { ParsedFileState, TimeRange } from '../types/app-types';
import {
  DEFAULT_GAP_THRESHOLD_MS,
  DEFAULT_MERGE_DISTANCE_METERS,
  DEFAULT_SELECTED_RANGES,
  GAP_THRESHOLD_OPTIONS,
  MERGE_DISTANCE_OPTIONS,
  TIME_RANGES,
} from '../utils/constants';
import { decodeFitFile } from '../core/fit-parser';
import { trackExampleFileLoaded, trackFitFileParsed } from '../utils/analytics';
import { useAnalysisResult } from './hooks/useAnalysisResult';
import { AnalysisControls, RangeOption } from './components/AnalysisControls';
import { ActivitySummary } from './components/ActivitySummary';
import { SlowPeriodList } from './components/SlowPeriodList';
import { SlowPeriodSummary } from './components/SlowPeriodSummary';
import { FileSummary } from './components/FileSummary';
import { Icon } from './components/Icon';
import { UploadPanel } from './components/UploadPanel';
import { HeroSection } from './components/HeroSection';
import { AnalysisHeader } from './components/AnalysisHeader';
import { SidebarFooterCard } from './components/SidebarFooterCard';
import { LoadingBanner } from './components/LoadingBanner';
import { ErrorBanner } from './components/ErrorBanner';
import { ActivityMapSection } from './components/ActivityMapSection';

const EXAMPLE_FIT_FILE = 'GreatBritishEscapades2025.fit';

const RANGE_OPTIONS: RangeOption[] = TIME_RANGES.map(({ id, label }) => ({
  value: id,
  label,
}));

interface LoadFileOptions {
  logMessage?: string;
  fallbackErrorMessage?: string;
}

export default function App(): ReactElement {
  const [parsedFile, setParsedFile] = useState<ParsedFileState | null>(null);
  const [selectedRanges, setSelectedRanges] = useState<TimeRange[]>(DEFAULT_SELECTED_RANGES);
  const [gapThreshold, setGapThreshold] = useState<number>(DEFAULT_GAP_THRESHOLD_MS);
  const [mergeDistanceMeters, setMergeDistanceMeters] = useState<number>(DEFAULT_MERGE_DISTANCE_METERS);
  const [showOverlays, setShowOverlays] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const loadRequestIdRef = useRef(0);

  const { analysisResult, analysisError } = useAnalysisResult({
    parsedFile,
    selectedRanges,
    gapThreshold,
    mergeDistanceMeters,
  });

  const loadFile = useCallback(
    async (fileOrLoader: File | (() => Promise<File>), options?: LoadFileOptions) => {
      const requestId = ++loadRequestIdRef.current;
      try {
        setIsLoading(true);
        setFileError(null);
        const file = typeof fileOrLoader === 'function' ? await fileOrLoader() : fileOrLoader;
        if (loadRequestIdRef.current !== requestId) {
          return;
        }
        const fitData = await decodeFitFile(file);
        if (loadRequestIdRef.current !== requestId) {
          return;
        }
        setParsedFile({ fitData, fileName: file.name });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        trackFitFileParsed();
      } catch (error) {
        if (loadRequestIdRef.current !== requestId) {
          return;
        }
        console.error(options?.logMessage ?? 'Error parsing FIT file', error);
        setFileError(
          error instanceof Error
            ? error.message
            : (options?.fallbackErrorMessage ?? 'Unknown error parsing FIT file')
        );
      } finally {
        if (loadRequestIdRef.current === requestId) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  const handleFileSelection = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith('.fit')) {
        setFileError('Please select a .fit file');
        return;
      }

      await loadFile(file);
    },
    [loadFile]
  );

  const handleExampleLoad = useCallback(async () => {
    trackExampleFileLoaded();
    await loadFile(
      async () => {
        const response = await fetch(EXAMPLE_FIT_FILE);
        if (!response.ok) {
          throw new Error(`Failed to load example file: ${response.status}`);
        }

        const arrayBuffer = await response.arrayBuffer();
        return new File([arrayBuffer], EXAMPLE_FIT_FILE, { type: 'application/octet-stream' });
      },
      {
        logMessage: 'Failed to load example file',
        fallbackErrorMessage: 'Unable to load example file',
      }
    );
  }, [loadFile]);

  const handleReset = useCallback(() => {
    loadRequestIdRef.current += 1;
    setIsLoading(false);
    setParsedFile(null);
    setFileError(null);
  }, []);

  const toggleRangeSelection = (range: TimeRange) => {
    // Filtering the table keeps the selection in canonical order
    setSelectedRanges(current => {
      const selected = current.includes(range)
        ? current.filter(item => item !== range)
        : [...current, range];
      return DEFAULT_SELECTED_RANGES.filter(id => selected.includes(id));
    });
  };

  const combinedError = fileError ?? analysisError;

  // Show hero landing page when no file is loaded
  if (!parsedFile) {
    return (
      <HeroSection
        onFileSelected={handleFileSelection}
        onExampleLoad={handleExampleLoad}
        isLoading={isLoading}
        error={fileError}
      />
    );
  }

  const hasRecords = (analysisResult?.fitData.recordMesgs?.length ?? 0) > 0;

  // Show analysis view once a file is loaded
  return (
    <div className="w-full bg-slate-50/50 min-h-screen">
      <AnalysisHeader onReset={handleReset} />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex w-full flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
          {/* Sidebar */}
          <aside className="scrollbar-hidden lg:sticky lg:w-80 lg:flex-none lg:max-h-[calc(100vh-120px)] lg:overflow-y-auto">
            <div className="flex flex-col gap-4">
              <UploadPanel
                parsedFile={parsedFile}
                onFileSelected={handleFileSelection}
                onExampleLoad={handleExampleLoad}
                isLoading={isLoading}
              />

              <AnalysisControls
                rangeOptions={RANGE_OPTIONS}
                selectedRanges={selectedRanges}
                onToggleRange={toggleRangeSelection}
                gapThreshold={gapThreshold}
                gapThresholdOptions={GAP_THRESHOLD_OPTIONS}
                onGapThresholdChange={setGapThreshold}
                mergeDistanceMeters={mergeDistanceMeters}
                mergeDistanceOptions={MERGE_DISTANCE_OPTIONS}
                onMergeDistanceChange={setMergeDistanceMeters}
                showOverlays={showOverlays}
                onShowOverlaysChange={setShowOverlays}
              />

              <SidebarFooterCard />
            </div>
          </aside>

          {/* Main content */}
          <div className="w-full min-w-0 lg:flex-1">
            <div className="flex flex-col gap-6">
              {isLoading && <LoadingBanner />}

              {combinedError && <ErrorBanner message={combinedError} />}

              {analysisResult && (
                <>
                  {hasRecords && (
                    <>
                      {analysisResult.startTime && analysisResult.endTime ? (
                        <ActivitySummary analysisResult={analysisResult} />
                      ) : (
                        <div className="flex items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50/80 p-4 text-orange-700">
                          <Icon name="triangle-exclamation" />
                          <span>Could not determine start/end times from this FIT file.</span>
                        </div>
                      )}

                      <SlowPeriodSummary analysisResult={analysisResult} />

                      <ActivityMapSection
                        activityRoute={analysisResult.activityRoute}
                        slowPeriods={analysisResult.slowPeriods}
                        showOverlays={showOverlays}
                      />

                      <SlowPeriodList analysisResult={analysisResult} />
                    </>
                  )}

                  <FileSummary analysisResult={analysisResult} />
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
