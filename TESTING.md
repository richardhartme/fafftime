# Testing Guide

This project uses **Vitest** with a **jsdom** environment. Tests are written in TypeScript and live next to the code they cover.

## Running Tests

```bash
npm test                # Run the suite (watches for changes in an interactive terminal)
npm run test:watch      # Explicit watch mode
npm run test:coverage   # Run with V8 coverage; reports are written to coverage/
npm run test:ui         # Open the Vitest UI (requires @vitest/ui, which is not installed by default)
```

To run a single file or filter by test name:

```bash
npx vitest run src/core/data-analyzer.test.ts
npx vitest run -t "findTimestampGaps"
```

## Test Structure

Tests are colocated with their source files and picked up by the `src/**/*.test.*` pattern in `vite.config.ts`:

| Test file | Covers |
| --- | --- |
| `src/core/analysis.test.ts` | `buildAnalysisResult` and `calculateSlowPeriodStatistics` |
| `src/core/data-analyzer.test.ts` | Slow period detection, speed-from-distance fallback, `findTimestampGaps`, merging, and recording gap helpers |
| `src/core/fit-parser.test.ts` | `decodeFitFile` and `extractActivityTimes` (with `@garmin/fitsdk` mocked) |
| `src/ui/App.test.tsx` | App shell flows, loading/error banners, reset handling, and map remount lifecycle |
| `src/ui/components/ActivityMap.test.tsx` | Full-activity Leaflet map lifecycle, overlays, empty-GPS, and missing-CDN states |
| `src/ui/components/AnalysisControls.test.tsx` | Time-range toggles, threshold/merge selects, and map overlay toggle |
| `src/ui/components/Icon.test.tsx` | Font Awesome `<Icon>` classes, spacing, and `aria-hidden` attributes |
| `src/ui/components/MiniMap.test.tsx` | Per-period Leaflet mini-map rendering, full-route toggle, gap markers, and cleanup |
| `src/ui/components/PeriodCard.test.tsx` | Faff and recording gap card rendering, metadata, map links, and accessibility |
| `src/ui/components/SlowPeriodList.test.tsx` | Empty state, heading counts, and ordered `PeriodCard` rendering |
| `src/ui/components/SlowPeriodSummary.test.tsx` | Summary stats cards, activity-share formatting, and CSV export trigger |
| `src/ui/components/UploadPanel.test.tsx` | Sidebar file upload panel toggle and state reset on file changes |
| `src/ui/hooks/useAnalysisResult.test.tsx` | Memoized analysis computation and error handling in `useAnalysisResult` |
| `src/ui/map-helpers.test.ts` | Shared Leaflet marker, directional chevron, and GPS-availability helpers |
| `src/utils/constants.test.ts` | Threshold options and formatted constants |
| `src/utils/csv-export.test.ts` | CSV export formatting, gap rows, escaping, and file download |
| `src/utils/gps-utils.test.ts` | Semicircle → degree conversion and GPS helpers |
| `src/utils/leaflet.test.ts` | Safe global Leaflet accessor |
| `src/utils/map-links.test.ts` | Google Maps and Street View URL generation |
| `src/utils/time-utils.test.ts` | Duration formatting and time range matching |

### Configuration

- `vite.config.ts` sets up the jsdom environment, global test APIs, the `@` → `src/` alias, and coverage settings under `test`.
- There is no global setup file. Any mocks are declared in the test file that needs them.

## Coverage

Automated tests cover the pure analysis pipeline (`src/core/`), shared utilities (`src/utils/`), and the React UI (`src/ui/`), including component rendering, hooks, and Leaflet map behavior (using the shared mock harness in `src/ui/test-helpers/mock-leaflet.ts`). For visual and real-browser verification, run `npm run dev` and use the **View Example Analysis** button, which loads `src/assets/data/GreatBritishEscapades2025.fit`.

## Writing Tests

Put new tests beside the module they cover, named `<module>.test.ts` (or `<Component>.test.tsx` for React components):

```typescript
import { describe, expect, it } from 'vitest';

import { formatDuration } from './time-utils';

describe('formatDuration', () => {
  it('formats hours, minutes and seconds', () => {
    expect(formatDuration(7322)).toBe('2h 2m 2s');
  });
});
```

### Mocking

Use `vi.mock` inside the test file. For an example, see how `src/core/fit-parser.test.ts` mocks `@garmin/fitsdk` to control what the decoder returns:

```typescript
vi.mock('@garmin/fitsdk', () => ({
  Stream: { fromByteArray: vi.fn() },
  Decoder: class {
    read() {
      return { messages: {}, errors: [] };
    }
  },
}));
```

Leaflet is loaded from a CDN at runtime and is not available under jsdom. Code that touches the global `L` needs a stub — use `createMockLeaflet()` from `src/ui/test-helpers/mock-leaflet.ts` with `vi.stubGlobal('L', rig.leaflet)` for map component tests.

## Best Practices

- **Test pure functions first.** The analysis modules in `src/core/` and `src/utils/` take plain data and return plain data, so they are the easiest to test.
- **Use descriptive names**, e.g. `it('returns null when no GPS coordinates are provided')` rather than `it('handles edge case')`.
- **Cover edge cases** such as empty record arrays, missing GPS data, zero durations, and gaps exactly at the threshold.
- **Keep tests independent.** Reset mocks in `beforeEach` with `vi.clearAllMocks()` when a file shares mock state.

## Future Testing Goals

- [x] Component tests for the React UI (DOM & Leaflet map component tests in `src/ui/`)
- [ ] Integration test that runs the bundled example FIT file through the full pipeline
- [ ] Performance tests for large FIT files
- [ ] E2E tests using Playwright
