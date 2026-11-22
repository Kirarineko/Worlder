import { open } from 'node:fs/promises';

export interface ImageDimensions {
  width: number;
  height: number;
  format: 'png' | 'jpeg' | 'webp' | 'gif' | 'bmp';
}

const HEADER_BYTES = 2 * 1024 * 1024;

function readPng(buffer: Buffer): ImageDimensions | null {
  if (buffer.length < 24) {
    return null;
  }
  if (
    buffer[0] !== 0x89 ||
    buffer[1] !== 0x50 ||
    buffer[2] !== 0x4e ||
    buffer[3] !== 0x47
  ) {
    return null;
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height, format: 'png' } : null;
}

function readGif(buffer: Buffer): ImageDimensions | null {
  if (buffer.length < 10) {
    return null;
  }
  const signature = buffer.toString('ascii', 0, 6);
  if (signature !== 'GIF87a' && signature !== 'GIF89a') {
    return null;
  }
  const width = buffer.readUInt16LE(6);
  const height = buffer.readUInt16LE(8);
  return width > 0 && height > 0 ? { width, height, format: 'gif' } : null;
}

function readBmp(buffer: Buffer): ImageDimensions | null {
  if (buffer.length < 26) {
    return null;
  }
  if (buffer.toString('ascii', 0, 2) !== 'BM') {
    return null;
  }
  const width = Math.abs(buffer.readInt32LE(18));
  const height = Math.abs(buffer.readInt32LE(22));
  return width > 0 && height > 0 ? { width, height, format: 'bmp' } : null;
}

function readJpeg(buffer: Buffer): ImageDimensions | null {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return null;
  }
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    let marker = buffer[offset + 1] as number;
    while (marker === 0xff && offset + 2 < buffer.length) {
      offset += 1;
      marker = buffer[offset + 1] as number;
    }
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9) {
      continue;
    }
    if (offset + 2 > buffer.length) {
      return null;
    }
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) {
      return null;
    }
    const isStartOfFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isStartOfFrame) {
      if (offset + 7 > buffer.length) {
        return null;
      }
      const height = buffer.readUInt16BE(offset + 3);
      const width = buffer.readUInt16BE(offset + 5);
      return width > 0 && height > 0 ? { width, height, format: 'jpeg' } : null;
    }
    offset += length;
  }
  return null;
}

function readWebp(buffer: Buffer): ImageDimensions | null {
  if (
    buffer.length < 30 ||
    buffer.toString('ascii', 0, 4) !== 'RIFF' ||
    buffer.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    return null;
  }
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const width = 1 + buffer.readUIntLE(24, 3);
    const height = 1 + buffer.readUIntLE(27, 3);
    return { width, height, format: 'webp' };
  }
  if (chunk === 'VP8 ') {
    const start = buffer.indexOf(Buffer.from([0x9d, 0x01, 0x2a]), 20);
    if (start === -1 || start + 7 > buffer.length) {
      return null;
    }
    const width = buffer.readUInt16LE(start + 3) & 0x3fff;
    const height = buffer.readUInt16LE(start + 5) & 0x3fff;
    return width > 0 && height > 0 ? { width, height, format: 'webp' } : null;
  }
  if (chunk === 'VP8L') {
    if (buffer.length < 25 || buffer[20] !== 0x2f) {
      return null;
    }
    const b0 = buffer[21] as number;
    const b1 = buffer[22] as number;
    const b2 = buffer[23] as number;
    const b3 = buffer[24] as number;
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return { width, height, format: 'webp' };
  }
  return null;
}

export function readImageDimensions(buffer: Buffer): ImageDimensions | null {
  return (
    readPng(buffer) ??
    readJpeg(buffer) ??
    readWebp(buffer) ??
    readGif(buffer) ??
    readBmp(buffer)
  );
}

export async function readImageFileDimensions(path: string): Promise<ImageDimensions> {
  const handle = await open(path, 'r');
  try {
    const buffer = Buffer.alloc(HEADER_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, HEADER_BYTES, 0);
    const dimensions = readImageDimensions(buffer.subarray(0, bytesRead));
    if (!dimensions) {
      throw new Error('无法识别图片尺寸, 请使用 PNG, JPG, WebP 或 GIF');
    }
    return dimensions;
  } finally {
    await handle.close();
  }
}