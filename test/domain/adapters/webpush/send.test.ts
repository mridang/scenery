/**
 * @packageDocumentation
 *
 * Tests for the Web Push sender: it encrypts, signs, posts and classifies.
 */

import { describe, expect, it } from '@jest/globals';

import { Base64Url } from '@/domain/adapters/webpush/encode';
import { WebPushSender } from '@/domain/adapters/webpush/send';

async function keyPair(): Promise<{ pub: string; priv: string }> {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign'],
  );
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const codec = new Base64Url();
  const point = codec.concatBytes(
    new Uint8Array([4]),
    codec.b64uDecode(jwk.x ?? ''),
    codec.b64uDecode(jwk.y ?? ''),
  );
  return { pub: codec.b64uEncode(point), priv: jwk.d ?? '' };
}

describe('WebPushSender', () => {
  it.each([
    [201, false],
    [410, true],
    [404, true],
    [503, false],
  ])('reports status %i with gone=%s', async (status, gone) => {
    const vapid = await keyPair();
    const subscriber = await keyPair();
    const auth = new Base64Url().b64uEncode(new Uint8Array(16));
    const sender = new WebPushSender(
      {
        publicKey: vapid.pub,
        privateKey: vapid.priv,
        subject: 'mailto:a@b.test',
      },
      { fetcher: async () => new Response(null, { status }) },
    );

    const result = await sender.send(
      { endpoint: 'https://push.test/x', p256dh: subscriber.pub, auth },
      { title: 't', body: 'b' },
    );

    expect(result).toEqual({
      endpoint: 'https://push.test/x',
      status,
      gone,
    });
  });
});
