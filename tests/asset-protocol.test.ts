import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { registerAssetProtocol } from '../src/main/protocol';
import type { Workspace } from '../src/main/workspace';

const mocks = vi.hoisted(() => ({
  handle: vi.fn<(scheme: string, handler: (request: Request) => Promise<Response>) => void>()
}));

vi.mock('electron', () => ({ protocol: { handle: mocks.handle } }));

it('serves the asset incrementally and lets the reader cancel', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'worlder-asset-'));
  try {
    const abs = join(dir, 'map.png');
    const bytes = Buffer.alloc(1024 * 1024, 42);
    await writeFile(abs, bytes);
    registerAssetProtocol({
      world: { resolveAsset: async () => ({ abs, mime: 'image/png' }) }
    } as unknown as Workspace);
    const handle = mocks.handle.mock.calls[0]![1];
    const request = new Request('worlder-asset://world/map.png');
    const response = await handle(request);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    const reader = response.body!.getReader();
    try {
      const first = await reader.read();
      expect(first.done).toBe(false);
      expect(first.value!.byteLength).toBeLessThan(bytes.byteLength);
      expect(first.value![0]).toBe(42);
    } finally {
      await reader.cancel();
    }
    const full = await handle(request);
    expect(Buffer.from(await full.arrayBuffer()).equals(bytes)).toBe(true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
