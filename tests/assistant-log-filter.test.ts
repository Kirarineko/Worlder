import { describe, expect, it } from 'vitest';
import { shouldSurfaceHostLogError } from '../src/main/assistant/log-filter';

describe('assistant log filter', () => {
  it('hides background models.dev refresh failures', () => {
    expect(shouldSurfaceHostLogError('Failed to fetch models.dev')).toBe(false);
    expect(
      shouldSurfaceHostLogError('failed to fetch models.dev: network error')
    ).toBe(false);
  });

  it('keeps other host errors visible', () => {
    expect(shouldSurfaceHostLogError('Provider request failed')).toBe(true);
    expect(shouldSurfaceHostLogError('Session database error')).toBe(true);
  });
});