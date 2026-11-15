import { readFile } from 'node:fs/promises';
import { protocol } from 'electron';
import type { Workspace } from './workspace';

const SCHEME = 'worlder-asset';

export function registerAssetScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true
      }
    }
  ]);
}

export function registerAssetProtocol(workspace: Workspace): void {
  protocol.handle(SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      if (url.host !== 'world') {
        return new Response('Not found', { status: 404 });
      }
      const relative = url.pathname
        .replace(/^\/+/, '')
        .split('/')
        .map((part) => decodeURIComponent(part))
        .join('/');
      const asset = await workspace.world.resolveAsset(relative);
      const data = await readFile(asset.abs);
      return new Response(new Uint8Array(data), {
        status: 200,
        headers: {
          'Content-Type': asset.mime,
          'Cache-Control': 'no-cache'
        }
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}