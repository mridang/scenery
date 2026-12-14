/**
 * @packageDocumentation
 *
 * What the server says about itself, and the instructions an assistant reads
 * when it connects.
 */

import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/domain/site';

/**
 * Icons for connector lists, as absolute HTTPS addresses on this site. The files
 * are in `public/icons` and also back the web app manifest.
 */
const SERVER_ICONS = [
  {
    src: `${SITE_URL}/icons/icon-192.png`,
    mimeType: 'image/png',
    sizes: ['192x192'],
  },
  {
    src: `${SITE_URL}/icons/icon-512.png`,
    mimeType: 'image/png',
    sizes: ['512x512'],
  },
] as const;

/** The name, version and look this server reports about itself. */
export const SERVER_INFO = {
  name: SITE_NAME.toLowerCase(),
  title: SITE_NAME,
  version: '0.1.0',
  description: SITE_DESCRIPTION,
  websiteUrl: SITE_URL,
  icons: SERVER_ICONS,
} as const;

/** The instructions an assistant reads when it connects. */
export const INSTRUCTIONS =
  'Scenery tracks new movie releases and ranks them. Use list_movies to find movies, with filters for the time window, genre, language, score and talent. Use get_movie to show one movie by its IMDb id. Both show posters in a view. The catalogue is public, so no sign-in is needed.';
