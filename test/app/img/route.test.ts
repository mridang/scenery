import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';

import {
  ALLOWED_HOSTS,
  ALLOWED_WIDTHS,
  DEFAULT_WIDTH,
} from '@/domain/images/site';
import { ImageController } from '@/app/img/_controller';
import type { ImageCache } from '@/domain/images/service';
import type { ImagesLike } from '@/domain/images/proxy';

const IMMUTABLE_CACHE_CONTROL =
  /^public, max-age=\d+, s-maxage=\d+, immutable$/u;

/** What the access rules answer. */
interface AccessRules {
  signed: boolean;
  allowed: boolean;
  refusal?: Response;
}
const rules: AccessRules = {
  signed: true,
  allowed: true,
};

/** The app's access rules, as the controller is given them. */
const access = {
  authenticate: async () => rules.refusal,
  signatureValid: async () => rules.signed,
  mayFetch: async () => rules.allowed,
};

/** The Images binding and the edge cache a test may give the controller. */
interface StandIns {
  images?: ImagesLike;
  cache?: ImageCache;
}
/** The work the controller asked to finish after the response. */
let waiting: Promise<unknown>[] = [];

/** A controller built from the stand-ins the test gives it. */
function controller(standIns: StandIns = {}): ImageController {
  return new ImageController({
    access,
    cache: standIns.cache,
    images: standIns.images,
    background: (work) => {
      waiting.push(work);
    },
  });
}

const PHOTO = `https://${ALLOWED_HOSTS?.[0] ?? 'photos.example.org'}/soup.jpg`;
const WIDTH = ALLOWED_WIDTHS[0] ?? DEFAULT_WIDTH;

const realFetch = globalThis.fetch;
let fetched: string[];

/** Make every fetch answer with a fresh response from `respond`. */
function serving(respond: () => Response): void {
  globalThis.fetch = async (url: RequestInfo | URL) => {
    fetched.push(url instanceof Request ? url.url : String(url));
    return respond();
  };
}

/** A small JPEG response. */
const jpeg = () =>
  new Response(new Uint8Array([1, 2, 3]), {
    headers: { 'content-type': 'image/jpeg' },
  });

/** A request for a picture. */
const ask = async (
  url = PHOTO,
  width: string | number = WIDTH,
  standIns: StandIns = {},
) =>
  controller(standIns).handle(
    new Request(
      `https://app.test/img?url=${encodeURIComponent(url)}&w=${width}`,
    ),
  );

beforeEach(() => {
  rules.signed = true;
  rules.allowed = true;
  delete rules.refusal;
  waiting = [];
  fetched = [];
  serving(jpeg);
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('GET /img', () => {
  it('sends a picture sealed and kept by the browser for good', async () => {
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('cache-control')).toMatch(IMMUTABLE_CACHE_CONTROL);
    expect(res.headers.get('content-security-policy')).toContain('sandbox');
    expect(res.headers.get('content-disposition')).toBe('inline');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cross-origin-resource-policy')).toBe(
      'cross-origin',
    );
    expect(res.headers.get('etag')).toBeTruthy();
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    expect(fetched).toEqual([PHOTO]);
  });

  it("sends the access rules' refusal as it is, without fetching", async () => {
    rules.refusal = new Response('no', { status: 401 });
    const res = await ask();
    expect(res.status).toBe(401);
    expect(fetched).toEqual([]);
  });

  it('answers 403, without fetching, when the access rules do not allow the picture', async () => {
    rules.allowed = false;
    const denied = await ask();
    expect(denied.status).toBe(403);
    rules.allowed = true;
    rules.signed = false;
    const unsigned = await ask();
    expect(unsigned.status).toBe(403);
    expect(fetched).toEqual([]);
  });

  it('answers 400 for an address that is not a public image, and for none', async () => {
    const insecure = await ask('http://127.0.0.1/x.png');
    expect(insecure.status).toBe(400);
    const notImage = await ask('file:///etc/passwd');
    expect(notImage.status).toBe(400);
    const noUrl = await controller().handle(
      new Request('https://app.test/img?w=640'),
    );
    expect(noUrl.status).toBe(400);
    expect(fetched).toEqual([]);
  });

  it.each([
    ['gone', () => new Response('', { status: 404 })],
    ['failing', () => new Response('', { status: 500 })],
    [
      'not an image',
      () =>
        new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    ],
  ])('answers 204 for a picture that is %s', async (_n, make) => {
    serving(make);
    const res = await ask();
    expect(res.status).toBe(204);
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
  });

  it('scales a large picture with the Images binding, to the snapped width, and sends WebP', async () => {
    const widths: number[] = [];
    const images: ImagesLike = {
      input: () => ({
        transform: (options: { width: number }) => {
          widths.push(options.width);
          return {
            output: async () => ({
              response: () => new Response(new Uint8Array([9])),
            }),
          };
        },
      }),
    };
    serving(
      () =>
        new Response(new Uint8Array(100_000), {
          headers: { 'content-type': 'image/jpeg' },
        }),
    );
    const res = await ask(PHOTO, 1, { images });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(widths).toEqual([Math.min(...ALLOWED_WIDTHS)]);
  });

  it('sends the original as it is when the deployment has no Images binding', async () => {
    serving(
      () =>
        new Response(new Uint8Array(100_000), {
          headers: { 'content-type': 'image/jpeg' },
        }),
    );
    const res = await ask();
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    const body = await res.arrayBuffer();
    expect(body.byteLength).toBe(100_000);
  });

  describe('with an edge cache', () => {
    /** A cache that holds what it is given, and the keys it was asked to store. */
    function cacheHolding(initial?: Response) {
      const puts: string[] = [];
      const cache: ImageCache = {
        match: async () => initial,
        put: async (key: Request) => {
          puts.push(key.url);
        },
      };
      return { cache, puts };
    }

    it('answers from the cache without fetching', async () => {
      const { cache } = cacheHolding(
        new Response('cached', {
          headers: { 'content-type': 'image/webp', etag: '"v1"' },
        }),
      );
      const res = await ask(PHOTO, WIDTH, { cache });
      expect(res.status).toBe(200);
      expect(await res.text()).toBe('cached');
      expect(fetched).toEqual([]);
    });

    it('keeps a copy of a picture it fetched, after the response is sent', async () => {
      const { cache, puts } = cacheHolding();
      const res = await ask(PHOTO, WIDTH, { cache });
      expect(res.status).toBe(200);
      await Promise.all(waiting);
      expect(puts).toEqual([
        `https://images.invalid/${WIDTH}/${encodeURIComponent(PHOTO)}`,
      ]);
    });
  });
});
