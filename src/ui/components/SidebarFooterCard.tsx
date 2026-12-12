import { ReactElement } from 'react';
import { FEEDBACK_MAILTO_URL, GITHUB_REPO_URL } from '../../utils/constants';
import { Icon } from './Icon';

export function SidebarFooterCard(): ReactElement {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500">
      <p className="mb-2">Your FIT files are processed locally in your browser.</p>
      <p className="mb-3 text-slate-600 font-medium">Have feedback or issues? Let us know.</p>
      <div className="flex items-center gap-3">
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-slate-700 hover:text-blue-600 transition-colors"
        >
          <Icon name="github" prefix="brands" />
          GitHub
        </a>
        <span className="text-slate-300">|</span>
        <a
          href={FEEDBACK_MAILTO_URL}
          className="inline-flex items-center gap-1.5 text-slate-700 hover:text-blue-600 transition-colors"
        >
          <Icon name="envelope" />
          Email
        </a>
      </div>
    </div>
  );
}
