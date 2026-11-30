import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

const SKIP_DIRECTORIES = new Set(['.git', '.opencode', 'node_modules']);
const MAX_FILES = 100;

export async function discoverAgentsFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  const walk = async (directory: string): Promise<void> => {
    if (files.length >= MAX_FILES) {
      return;
    }
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      if (entry.isFile() && entry.name.toLowerCase() === 'agents.md') {
        files.push(join(directory, entry.name));
      }
    }
    for (const entry of entries) {
      if (files.length >= MAX_FILES) {
        return;
      }
      if (
        entry.isDirectory() &&
        !SKIP_DIRECTORIES.has(entry.name.toLowerCase())
      ) {
        await walk(join(directory, entry.name));
      }
    }
  };
  await walk(root);
  return files;
}