import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  describeAttachment,
  readAttachmentFile
} from '../src/main/assistant/attachments';

const directories: string[] = [];

async function directory(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'worlder-attachment-'));
  directories.push(dir);
  return dir;
}

afterAll(async () => {
  await Promise.all(
    directories.map((dir) => rm(dir, { recursive: true, force: true }))
  );
});

describe('assistant attachments', () => {
  it('describes an image with a preview', async () => {
    const dir = await directory();
    const file = join(dir, '预览 图片.png');
    await writeFile(file, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const attachment = await describeAttachment(file);
    expect(attachment.name).toBe('预览 图片.png');
    expect(attachment.mime).toBe('image/png');
    expect(attachment.uri.startsWith('file:')).toBe(true);
    expect(attachment.preview?.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('reads external text without modification', async () => {
    const dir = await directory();
    const file = join(dir, 'notes.md');
    await writeFile(file, '\uFEFFhello');
    const result = await readAttachmentFile(file);
    expect(result.kind).toBe('text');
    expect(result.content).toBe('hello');
    expect(result.mime).toBe('text/markdown');
  });

  it('rejects relative paths', async () => {
    await expect(readAttachmentFile('notes.md')).rejects.toThrow('绝对路径');
  });
});