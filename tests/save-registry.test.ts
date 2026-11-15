import { afterEach, describe, expect, it } from 'vitest';
import { flushAllSaves, registerFlushHandler } from '../src/renderer/src/state/saveRegistry';

const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup();
  }
});

describe('saveRegistry', () => {
  it('flushes every registered handler', async () => {
    const calls: string[] = [];
    cleanups.push(
      registerFlushHandler('a', async () => {
        calls.push('a');
        return true;
      })
    );
    cleanups.push(
      registerFlushHandler('b', async () => {
        calls.push('b');
      })
    );

    expect(await flushAllSaves()).toBe(true);
    expect(calls.sort()).toEqual(['a', 'b']);
  });

  it('fails when one handler fails', async () => {
    cleanups.push(registerFlushHandler('bad', async () => false));
    expect(await flushAllSaves()).toBe(false);
  });

  it('removes unregistered handlers', async () => {
    const cleanup = registerFlushHandler('temp', async () => {
      throw new Error('should not run');
    });
    cleanup();
    expect(await flushAllSaves()).toBe(true);
  });
});