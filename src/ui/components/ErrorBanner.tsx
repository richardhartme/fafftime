import { ReactElement } from 'react';
import { Icon } from './Icon';

interface ErrorBannerProps {
  message: string;
  className?: string;
}

export function ErrorBanner({ message, className }: ErrorBannerProps): ReactElement {
  const classes = [
    'flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50/80 p-4 text-red-700',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div role="alert" className={classes}>
      <Icon name="circle-xmark" className="text-xl" />
      <span>{message}</span>
    </div>
  );
}
