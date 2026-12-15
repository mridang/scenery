/**
 * @packageDocumentation
 *
 * Tests for `answer-buttons`.
 */

import { describe, expect, it } from '@jest/globals';

import { AnswerButtons } from '@/app/(site)/_components/answer-buttons';
import { htmlAt } from '../../../helpers/render';

/** The Maybe button, pressed. */
const MAYBE_PRESSED = /aria-pressed="true"[^>]*>Maybe</u;

describe('AnswerButtons', () => {
  it('offers the three answers', () => {
    const markup = htmlAt(<AnswerButtons imdbId="tt1" answer={undefined} />);

    expect(markup).toContain('>Want</button>');
    expect(markup).toContain('>Maybe</button>');
    expect(markup).toContain('>Skip</button>');
    expect(markup).not.toContain('aria-pressed="true"');
  });

  it('marks the answer given', () => {
    const markup = htmlAt(<AnswerButtons imdbId="tt1" answer={1} />);

    expect(markup).toMatch(MAYBE_PRESSED);
  });
});
