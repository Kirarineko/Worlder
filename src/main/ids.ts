import { randomBytes } from 'node:crypto';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function createEntryId(at = Date.now()): string {
  let time = '';
  let remaining = at;
  for (let index = 0; index < 10; index += 1) {
    time = CROCKFORD[remaining % 32] + time;
    remaining = Math.floor(remaining / 32);
  }
  const bytes = randomBytes(16);
  let random = '';
  for (let index = 0; index < 16; index += 1) {
    random += CROCKFORD[(bytes[index] ?? 0) & 31];
  }
  return `${time}${random}`;
}