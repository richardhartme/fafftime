import { ReactElement } from 'react';
import logoImage from '../../assets/images/logo.png';
import { GITHUB_REPO_URL } from '../../utils/constants';
import { Icon } from './Icon';

interface AnalysisHeaderProps {
  onReset: () => void;
}

export function AnalysisHeader({ onReset }: AnalysisHeaderProps): ReactElement {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <button
            type="button"
            onClick={onReset}
            className="flex items-center gap-3 rounded-lg transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2"
          >
            <img
              src={logoImage}
              alt=""
              className="w-auto h-9"
            />
            <span className="text-lg font-semibold text-slate-900">FaffTime</span>
          </button>
          <div className="flex items-center gap-4">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
            >
              <Icon name="github" prefix="brands" className="mr-1" />
              GitHub
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}
