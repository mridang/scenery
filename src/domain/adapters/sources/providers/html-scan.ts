/**
 * @packageDocumentation
 *
 * Linear-time scanners for the listing pages the source adapters download.
 * Each method reproduces what a backtracking regular expression would match,
 * without its worst case, so hostile HTML cannot make a page parse slowly.
 */

/**
 * One post found by {@link HtmlScan.postChunks}: the id from its marker and
 * the HTML that belongs to it.
 */
export interface HtmlPost {
  /** The digits captured from the post's marker. */
  readonly id: string;
  /** The post's HTML, from its marker to the next post's marker or the end of the page. */
  readonly chunk: string;
}

/**
 * Scanning helpers shared by the source adapters. They are pure functions over
 * strings, grouped as static methods so each adapter calls them by name.
 * @public
 */
export class HtmlScan {
  /** Matches a day number followed by an English ordinal suffix, such as `5th`. */
  public static readonly ORDINAL_SUFFIX = /(\d)(?:st|nd|rd|th)/u;

  /**
   * Finds where a run of whitespace that starts at `from` ends.
   * @param text - The text to scan.
   * @param from - The index the run starts at.
   * @returns The index just past the run, or `from` when no whitespace starts there.
   */
  public static skipWhitespace(text: string, from: number): number {
    const whitespace = Object.assign(/\s*/uy, { lastIndex: from });
    return from + (whitespace.exec(text)?.[0].length ?? 0);
  }

  /**
   * Reads the `href="..."` of an anchor whose opening text starts at `at`.
   * @param text - The text to scan.
   * @param at - The index of the opening text, such as `<a`.
   * @param opening - The opening text the anchor must start with.
   * @returns The href value and the index just past its closing quote, or `undefined` when the anchor has no href.
   */
  public static hrefAfter(
    text: string,
    at: number,
    opening: string,
  ): { href: string; end: number } | undefined {
    if (!text.startsWith(opening, at)) {
      return undefined;
    }
    const spaced = HtmlScan.skipWhitespace(text, at + opening.length);
    if (spaced === at + opening.length || !text.startsWith('href="', spaced)) {
      return undefined;
    }
    const from = spaced + 'href="'.length;
    const close = text.indexOf('"', from);
    return close > from
      ? { href: text.slice(from, close), end: close + 1 }
      : undefined;
  }

  /**
   * Reads the value that follows an attribute prefix, such as `title="Goto`.
   * The value is the text up to the next quote; when only spaces precede the
   * quote, the last space is the value.
   * @param text - The text to scan.
   * @param at - The index where the prefix starts.
   * @param prefix - The prefix, which must be followed by at least one space.
   * @returns The value and the index just past its closing quote, or `undefined` when no value follows.
   */
  public static quotedValue(
    text: string,
    at: number,
    prefix: string,
  ): { value: string; end: number } | undefined {
    const from = at + prefix.length;
    const word = HtmlScan.skipWhitespace(text, from);
    if (word === from) {
      return undefined;
    }
    const close = text.indexOf('"', word);
    if (close > word) {
      return { value: text.slice(word, close), end: close + 1 };
    }
    return close === word && word - from >= 2
      ? { value: text.slice(word - 1, word), end: word + 1 }
      : undefined;
  }

  /**
   * Lists every occurrence of `prefix` inside the tag that starts at `from`,
   * last one first, the order in which `[^>]*prefix` tries them.
   * @param text - The text to scan.
   * @param from - The index the tag's content starts at.
   * @param prefix - The text to look for.
   * @returns The indexes of the occurrences, last first.
   */
  public static prefixesInTag(
    text: string,
    from: number,
    prefix: string,
  ): readonly number[] {
    const gt = text.indexOf('>', from);
    const last = gt === -1 ? text.length - 1 : gt - 1;
    return Array.from(
      { length: Math.max(0, last - from + 1) },
      (_, offset) => last - offset,
    ).filter((at) => text.startsWith(prefix, at));
  }

  /**
   * Finds the first valid `prefix ...word"` attribute inside the tag that starts at `from`.
   * @param text - The text to scan.
   * @param from - The index the tag's content starts at.
   * @param prefix - The attribute prefix to look for.
   * @returns The first value found and where it ends, or `undefined` when none is valid.
   */
  public static titleInTag(
    text: string,
    from: number,
    prefix: string,
  ): { value: string; end: number } | undefined {
    return HtmlScan.prefixesInTag(text, from, prefix)
      .map((found) => HtmlScan.quotedValue(text, found, prefix))
      .find((title) => title !== undefined);
  }

  /**
   * Removes every `<...>` run from HTML. The result equals
   * `replaceAll(/<[^>]+>/g, '')`, computed in linear time.
   * @param html - The HTML to strip.
   * @returns The text with the tags removed.
   */
  public static stripTags(html: string): string {
    const open = html.indexOf('<');
    const close = open === -1 ? -1 : html.indexOf('>', open + 1);
    if (close === -1) {
      return html;
    }
    return close === open + 1
      ? html.slice(0, open + 1) + HtmlScan.stripTags(html.slice(open + 1))
      : html.slice(0, open) + HtmlScan.stripTags(html.slice(close + 1));
  }

  /**
   * Splits a listing page into posts. A post runs from its marker to the next
   * marker, or to the end of the page.
   * @param html - The listing page HTML.
   * @param marker - A global regular expression whose first group captures the post id.
   * @returns The posts in page order.
   */
  public static postChunks(html: string, marker: RegExp): HtmlPost[] {
    const starts = Array.from(html.matchAll(marker), (match) => ({
      id: match[1],
      idx: match.index,
    })).filter(
      (start): start is { id: string; idx: number } => start.id !== undefined,
    );
    return starts.map((start, index) => ({
      id: start.id,
      chunk: html.slice(start.idx, starts[index + 1]?.idx ?? html.length),
    }));
  }

  /**
   * Parses a date string with the JavaScript `Date` parser and formats it as ISO 8601.
   * @param text - The date text, already cleaned of site-specific decoration.
   * @returns The ISO string, or `undefined` when the parser rejects the text.
   */
  public static toIsoDate(text: string): string | undefined {
    const parsed = new Date(text);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
  }
}
