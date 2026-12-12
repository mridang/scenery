/**
 * @packageDocumentation
 *
 * The response shapes of the torrent sites, as Zod schemas plus their types.
 * Each one models its API's quirks so the providers can decode a body once and
 * then work with typed data.
 */

import { z } from 'zod';

import type { ApiModel } from '@/domain/http/client';

/**
 * One apibay stream row. Apibay sends every field as a string (sizes and
 * seeder counts included), so the schema models strings and the provider does
 * the numeric mapping with its null guards.
 * @public
 */
export const ApibayStreamSchema = z.object({
  info_hash: z.string(),
  name: z.string(),
  size: z.string().optional(),
  seeders: z.string().optional(),
});
/** One decoded apibay row. @public */
export type ApibayStream = z.infer<typeof ApibayStreamSchema> & ApiModel;

/** Apibay's `q.php` response: a bare array of streams. @public */
export const ApibayResponseSchema = z.array(ApibayStreamSchema);
/** The decoded apibay response. @public */
export type ApibayResponse = z.infer<typeof ApibayResponseSchema>;

/**
 * One Torrentio stream. The human `title` carries seeders, size and source in
 * an emoji-delimited line.
 * @public
 */
export const TorrentioStreamSchema = z.object({
  name: z.string().optional(),
  title: z.string().optional(),
  infoHash: z.string().optional(),
});
/** One decoded Torrentio stream. @public */
export type TorrentioStream = z.infer<typeof TorrentioStreamSchema> & ApiModel;

/** Torrentio's `/stream/movie/{id}.json` response. @public */
export const TorrentioResponseSchema = z.object({
  streams: z.array(TorrentioStreamSchema).optional(),
});
/** The decoded Torrentio response. @public */
export type TorrentioResponse = z.infer<typeof TorrentioResponseSchema> &
  ApiModel;
