import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Icon } from './Icon';

describe('Icon', () => {
  it('renders a solid FontAwesome icon with default spacing', () => {
    const html = renderToStaticMarkup(<Icon name="clock" />);

    expect(html).toContain('fa-solid');
    expect(html).toContain('fa-clock');
    expect(html).toContain('mr-[0.35rem]');
    expect(html).toContain('aria-hidden="true"');
  });

  it('supports brand and regular prefixes and custom className', () => {
    const brandHtml = renderToStaticMarkup(<Icon name="github" prefix="brands" className="text-lg" />);
    const regularHtml = renderToStaticMarkup(<Icon name="clock" prefix="regular" title="Time" />);

    expect(brandHtml).toContain('fa-brands');
    expect(brandHtml).toContain('fa-github');
    expect(brandHtml).toContain('text-lg');
    expect(regularHtml).toContain('fa-regular');
    expect(regularHtml).toContain('title="Time"');
  });

  it('omits trailing margin when spaced is false', () => {
    const html = renderToStaticMarkup(<Icon name="pause" spaced={false} className="text-sm" />);

    expect(html).toContain('fa-solid');
    expect(html).toContain('fa-pause');
    expect(html).toContain('text-sm');
    expect(html).not.toContain('mr-[0.35rem]');
  });
});
