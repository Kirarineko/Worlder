export function formatAppVersion(version: string): string {
  return version.replace(/-([0-9A-Za-z])/, '$1');
}