import { type ReactElement } from 'react';
import type { SlowPeriod } from '../../types/app-types';
import { ActivityMap } from './ActivityMap';

interface ActivityMapSectionProps {
  activityRoute: [number, number][];
  slowPeriods: SlowPeriod[];
  showOverlays: boolean;
}

export function ActivityMapSection({
  activityRoute,
  slowPeriods,
  showOverlays,
}: ActivityMapSectionProps): ReactElement {
  return (
    <section
      id="mapContainer"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      aria-labelledby="activity-map-title"
    >
      <header className="flex items-center gap-3">
        <div className="rounded-full bg-blue-100 p-2 text-blue-600">
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z" />
          </svg>
        </div>
        <h3 id="activity-map-title" className="text-lg font-semibold text-slate-900">
          Activity Map
        </h3>
      </header>

      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        <ActivityMap
          activityRoute={activityRoute}
          slowPeriods={slowPeriods}
          showOverlays={showOverlays}
        />
      </div>
    </section>
  );
}
