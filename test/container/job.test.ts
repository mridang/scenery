/**
 * @packageDocumentation
 *
 * Tests for `job`.
 */

import { describe, expect, it } from '@jest/globals';

import { RankingJob } from '@/container/job';

const rows = Array.from({ length: 30 }, (_, index) => [index % 3]);
const input = {
  scorer: 'lambdamart',
  rows,
  labels: rows.map((row) => row[0]),
  candidates: [[0], [2]],
};

const worker = (inputStatus = 200, outputStatus = 204) => {
  const sent: string[] = [];
  const send = async (url: unknown, init?: RequestInit): Promise<Response> => {
    if (String(url).endsWith('/input')) {
      return Response.json(input, { status: inputStatus });
    }
    sent.push(typeof init?.body === 'string' ? init.body : '');
    return new Response(null, { status: outputStatus });
  };
  return { job: new RankingJob(send), sent };
};

describe('RankingJob', () => {
  it('sends back one score per candidate', async () => {
    const { job, sent } = worker();
    await job.run();

    expect(JSON.parse(sent[0]!)).toEqual({
      scores: [expect.any(Number), expect.any(Number)],
    });
  });

  it('fails when there is no input', async () => {
    await expect(worker(500).job.run()).rejects.toThrow('No input: 500');
  });

  it('fails when the scores are refused', async () => {
    await expect(worker(200, 500).job.run()).rejects.toThrow(
      'Output refused: 500',
    );
  });
});
