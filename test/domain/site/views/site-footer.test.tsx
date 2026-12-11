import { describe, expect, it } from '@jest/globals';

import { LEGAL_LINKS, SiteFooter } from '@/domain/site/views/site-footer';
import { html } from '../../../helpers/render';

const PRIVACY_LINK = /<a [^>]*href="\/privacy"[^>]*>Privacy<\/a>/u;
const TERMS_LINK = /<a [^>]*href="\/terms"[^>]*>Terms<\/a>/u;
const SHOWN_COUNT = />3<\/span> of\s*5\s*shown/u;

describe('SiteFooter', () => {
  const out = html(
    <SiteFooter
      count={3}
      total={5}
      avgScore={71}
      lastUpdate={{
        scrapeAt: null,
        scrapeSource: null,
        enrichAt: null,
        torrentsAt: null,
        torrentsProvider: null,
      }}
      nowMs={0}
    />,
  );

  it('links the privacy policy and the terms', () => {
    expect(LEGAL_LINKS.map((link) => link.href)).toEqual([
      '/privacy',
      '/terms',
    ]);
    expect(out).toMatch(PRIVACY_LINK);
    expect(out).toMatch(TERMS_LINK);
  });

  it('shows how many movies are shown of how many', () => {
    expect(out).toMatch(SHOWN_COUNT);
  });
});
