import { describe, expect, it } from '@jest/globals';

import { isOperator } from '@/app/api/operations/_operator';

describe('isOperator', () => {
  it('lets every caller through when no secret is set, for local development', () => {
    expect(isOperator(null, undefined)).toBe(true);
  });

  it('lets through the caller who sends the secret as a bearer token', () => {
    expect(isOperator('Bearer s3cret', 's3cret')).toBe(true);
  });

  it('refuses a caller who sends no Authorization header when a secret is set', () => {
    expect(isOperator(null, 's3cret')).toBe(false);
  });

  it('refuses a caller who sends a different token', () => {
    expect(isOperator('Bearer guess', 's3cret')).toBe(false);
  });

  it('refuses the bare secret without the Bearer scheme', () => {
    expect(isOperator('s3cret', 's3cret')).toBe(false);
  });
});
