import { describe, expect, it } from '@jest/globals';

import { BRAND_NAME } from '@/domain/brand';
import { BrandMark, Logo } from '@/domain/views/site/logo';
import { cssClassesOf, html } from '../../../helpers/render';

describe('Logo', () => {
  it('is the mark and the name, linking home', () => {
    const out = html(<Logo />);
    expect(out).toContain('href="/"');
    expect(out).toContain('<svg');
    expect(out).toContain(BRAND_NAME);
  });

  it('accepts extra classes', () => {
    expect(cssClassesOf(html(<Logo className="mt-2" />), 'a')).toContain(
      'mt-2',
    );
  });
});

describe('BrandMark', () => {
  it('is a decorative drawing in the brand colour, sized by its class', () => {
    const out = html(<BrandMark className="size-14" />);
    expect(out).toContain('aria-hidden="true"');
    const classes = cssClassesOf(out, 'svg');
    expect(classes).toContain('text-brand');
    expect(classes).toContain('size-14');
  });
});
