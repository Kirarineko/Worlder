type FlushHandler = () => Promise<boolean | void>;

const handlers = new Map<string, FlushHandler>();

export function registerFlushHandler(key: string, handler: FlushHandler): () => void {
  handlers.set(key, handler);
  return () => {
    if (handlers.get(key) === handler) {
      handlers.delete(key);
    }
  };
}

export async function flushAllSaves(): Promise<boolean> {
  const results = await Promise.all(
    [...handlers.values()].map(async (handler) => {
      try {
        const value = await handler();
        return value !== false;
      } catch {
        return false;
      }
    })
  );
  return results.every(Boolean);
}