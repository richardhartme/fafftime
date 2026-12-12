import type { ReactElement } from 'react';

interface IconProps {
  name: string;
  prefix?: 'solid' | 'regular' | 'brands';
  className?: string;
  title?: string;
  spaced?: boolean;
}

export function Icon({
  name,
  prefix = 'solid',
  className = '',
  title,
  spaced = true,
}: IconProps): ReactElement {
  const prefixClass = prefix === 'brands' ? 'fa-brands' : prefix === 'regular' ? 'fa-regular' : 'fa-solid';
  const baseClasses = spaced ? 'inline-block mr-[0.35rem]' : 'inline-block';
  const classes = [baseClasses, prefixClass, `fa-${name}`, className].filter(Boolean).join(' ');

  return <i className={classes} aria-hidden={true} title={title}></i>;
}
