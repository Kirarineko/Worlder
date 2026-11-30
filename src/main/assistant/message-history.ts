export interface MessageHistoryPage<T> {
  data: T[];
  cursor: {
    next?: string | null;
  };
}

export interface MessageHistoryQuery {
  limit: number;
  order?: 'asc';
  cursor?: string;
}

export async function collectMessageHistory<T extends { id: string }>(
  loadPage: (input: MessageHistoryQuery) => Promise<MessageHistoryPage<T>>,
  limit = 200,
  maxPages = 100
): Promise<T[]> {
  const result: T[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const response = await loadPage({
      limit,
      ...(cursor ? { cursor } : { order: 'asc' })
    });
    let added = 0;
    for (const message of response.data) {
      if (seen.has(message.id)) {
        continue;
      }
      seen.add(message.id);
      result.push(message);
      added += 1;
    }
    const next = response.cursor?.next;
    if (!next || added === 0) {
      break;
    }
    cursor = next;
  }
  return result;
}