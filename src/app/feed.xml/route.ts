import { services } from '@/domain/services';
import { genericTransport, withRetry } from '@/domain/transport';
import { FeedController } from './_controller';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return new FeedController({
    db: services().db,
    transport: withRetry(genericTransport()),
  }).handle(request);
}
