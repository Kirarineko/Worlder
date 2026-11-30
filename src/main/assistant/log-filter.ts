const BACKGROUND_LOG_ERRORS = [/failed to fetch models\.dev/i];

export function shouldSurfaceHostLogError(message: string): boolean {
  return !BACKGROUND_LOG_ERRORS.some((pattern) => pattern.test(message));
}