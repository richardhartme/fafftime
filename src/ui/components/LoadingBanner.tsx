import { ReactElement } from 'react';

export function LoadingBanner(): ReactElement {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-3 rounded-2xl border border-blue-200 bg-blue-50/80 p-8 text-blue-700"
    >
      <svg className="w-6 h-6 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
      <span className="text-lg font-medium">Analysing your FIT file...</span>
    </div>
  );
}
