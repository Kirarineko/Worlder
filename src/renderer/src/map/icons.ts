import { LANDMARK_ICONS } from './landmark-icons';

const DEFAULT_ICON_COLOR = '#64d2ff';

function escapeAttribute(value: unknown): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function renderNodes(nodes: unknown): string {
  if (!Array.isArray(nodes)) {
    return '';
  }
  const parts: string[] = [];
  for (const node of nodes) {
    if (!Array.isArray(node)) {
      continue;
    }
    const [tag, attributes, children] = node as [
      string,
      Record<string, unknown> | undefined,
      unknown
    ];
    if (typeof tag !== 'string') {
      continue;
    }
    const attrs = Object.entries(attributes ?? {})
      .filter(([key]) => key !== 'key')
      .map(([key, value]) => `${key}="${escapeAttribute(value)}"`)
      .join(' ');
    const childrenMarkup = renderNodes(children);
    parts.push(`<${tag}${attrs ? ` ${attrs}` : ''}>${childrenMarkup}</${tag}>`);
  }
  return parts.join('');
}

export function normalizeLandmarkIconColor(value: unknown): string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
    ? value
    : DEFAULT_ICON_COLOR;
}

export function landmarkIconMarkup(
  id: string,
  color: string,
  size = 24
): string {
  const icon = LANDMARK_ICONS[id];
  if (!icon) {
    return '';
  }
  const safeColor = normalizeLandmarkIconColor(color);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${escapeAttribute(safeColor)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${renderNodes(icon.node)}</svg>`;
}

const urlCache = new Map<string, string>();

export function landmarkIconDataUrl(id: string, color: string): string {
  const safeColor = normalizeLandmarkIconColor(color);
  const key = `${id}:${safeColor}`;
  const cached = urlCache.get(key);
  if (cached) {
    return cached;
  }
  const markup = landmarkIconMarkup(id, safeColor, 28);
  const url = markup
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
    : '';
  urlCache.set(key, url);
  return url;
}

export function landmarkIconName(id: string): string {
  return LANDMARK_ICONS[id]?.name ?? id;
}