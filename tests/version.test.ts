import { describe, expect, it } from 'vitest';
import { formatAppVersion } from '../src/shared/version';

describe('formatAppVersion', () => {
  it('removes the semver hyphen for display', () => {
    expect(formatAppVersion('1.0.0-preview')).toBe('1.0.0preview');
    expect(formatAppVersion('0.1.0')).toBe('0.1.0');
  });
});