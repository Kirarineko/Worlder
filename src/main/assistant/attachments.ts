import { readFile, stat } from 'node:fs/promises';
import { basename, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AssistantAttachment } from '../../shared/assistant';
import type { ExternalFileReadResult } from '../../shared/types';
import { AppError } from '../errors';
import { isImagePath, mimeForPath } from '../mime';

const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 24 * 1024 * 1024;

function decodeText(buffer: Buffer): string {
  const content = buffer.toString('utf8');
  return content.startsWith('\uFEFF') ? content.slice(1) : content;
}

function dataUrl(mime: string, buffer: Buffer): string {
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

function assertAbsolute(filePath: string): string {
  if (!filePath || !isAbsolute(filePath)) {
    throw new AppError('INVALID_ARGUMENT', '附件路径必须是绝对路径');
  }
  return filePath;
}

export async function describeAttachment(
  filePath: string
): Promise<AssistantAttachment> {
  const abs = assertAbsolute(filePath);
  const info = await stat(abs);
  if (!info.isFile()) {
    throw new AppError('NOT_A_FILE', '附件不是文件');
  }
  const mime = mimeForPath(abs);
  let preview: string | undefined;
  if (isImagePath(abs) && info.size <= MAX_IMAGE_BYTES) {
    preview = dataUrl(mime, await readFile(abs));
  }
  return {
    uri: pathToFileURL(abs).href,
    path: abs,
    name: basename(abs),
    mime,
    size: info.size,
    ...(preview ? { preview } : {})
  };
}

export async function readAttachmentFile(
  filePath: string
): Promise<ExternalFileReadResult> {
  const abs = assertAbsolute(filePath);
  const info = await stat(abs);
  if (!info.isFile()) {
    throw new AppError('NOT_A_FILE', '附件不是文件');
  }
  const mime = mimeForPath(abs);
  const base = { path: abs, name: basename(abs), size: info.size, mime };
  if (isImagePath(abs)) {
    if (info.size > MAX_IMAGE_BYTES) {
      return { ...base, kind: 'too-large' };
    }
    return {
      ...base,
      kind: 'image',
      preview: dataUrl(mime, await readFile(abs))
    };
  }
  if (info.size > MAX_TEXT_BYTES) {
    return { ...base, kind: 'too-large' };
  }
  const buffer = await readFile(abs);
  if (buffer.subarray(0, 8192).includes(0)) {
    return { ...base, kind: 'binary' };
  }
  return { ...base, kind: 'text', content: decodeText(buffer) };
}