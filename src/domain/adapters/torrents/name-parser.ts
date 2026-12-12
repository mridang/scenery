/**
 * @packageDocumentation
 *
 * Reads quality, HDR and remux markers out of a torrent's name. Every provider
 * uses it so the rest of the system sees one consistent representation.
 */

import type { Quality } from '@/domain/modules/torrents';

const RESOLUTION_2160P = /(?:^|\W)(?:2160p|4K|UHD)(?:\W|$)/iu;
const RESOLUTION_1080P = /(?:^|\W)1080p(?:\W|$)/iu;
const RESOLUTION_720P = /(?:^|\W)720p(?:\W|$)/iu;
const RESOLUTION_480P = /(?:^|\W)480p(?:\W|$)/iu;
const HDR_MARKER = /\bHDR\b|\bDV\b|Dolby\s*Vision/iu;
const REMUX_MARKER = /\bREMUX\b/iu;

/**
 * Detects what a release name says about the video. Release names are
 * free-form, so this looks for the markers people conventionally use and
 * never guesses beyond them.
 * @public
 */
export class TorrentNameParser {
  /**
   * @param haystack - The release name, or any text that contains it.
   * @returns The highest resolution marker found (4K and UHD count as
   * `2160p`), or null when none is present.
   */
  public detectQuality(haystack: string): Quality | null {
    if (RESOLUTION_2160P.test(haystack)) {
      return '2160p';
    }
    if (RESOLUTION_1080P.test(haystack)) {
      return '1080p';
    }
    if (RESOLUTION_720P.test(haystack)) {
      return '720p';
    }
    if (RESOLUTION_480P.test(haystack)) {
      return '480p';
    }
    return null;
  }

  /**
   * @param haystack - The release name, or any text that contains it.
   * @returns True when it carries an HDR, DV or Dolby Vision marker.
   */
  public detectHdr(haystack: string): boolean {
    return HDR_MARKER.test(haystack);
  }

  /**
   * @param haystack - The release name, or any text that contains it.
   * @returns True when it carries a REMUX marker.
   */
  public detectRemux(haystack: string): boolean {
    return REMUX_MARKER.test(haystack);
  }
}
