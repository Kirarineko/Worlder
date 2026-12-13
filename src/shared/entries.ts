import type { SectionEntry, SectionPreset } from './types';

export const DEFAULT_BASE_FILE = '基础档案.md';

export const CARD_PRESETS = ['character', 'city', 'custom-card'] as const;
export type CardPreset = (typeof CARD_PRESETS)[number];
export type EntryPreset = CardPreset | 'custom-timeline';

export const CHARACTER_FACETS = [
  { key: 'hometown', label: '故乡' },
  { key: 'location', label: '所在地' },
  { key: 'factions', label: '阵营' }
] as const;

export const CITY_FACETS = [
  { key: 'continent', label: '地理' },
  { key: 'status', label: '地位' },
  { key: 'stance', label: '立场' }
] as const;

export interface NumericRange {
  min: number | null;
  max: number | null;
}

export interface EntryFilters {
  facets: Record<string, string[]>;
  ranges: Record<string, NumericRange>;
}

export const EMPTY_RANGE: NumericRange = { min: null, max: null };
const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });

export function isCardPreset(preset: SectionPreset): preset is CardPreset {
  return (CARD_PRESETS as readonly string[]).includes(preset);
}

export function isEntryPreset(preset: SectionPreset): preset is EntryPreset {
  return isCardPreset(preset) || preset === 'custom-timeline';
}

export function asString(value: unknown): string | null {
  if (typeof value === 'string') {
    const text = value.trim();
    return text.length > 0 ? text : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

export function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function fieldStrings(
  data: Record<string, unknown> | null | undefined,
  key: string
): string[] {
  const value = data?.[key];
  if (Array.isArray(value)) {
    return value
      .map((item) => asString(item))
      .filter((item): item is string => item !== null);
  }
  const single = asString(value);
  return single ? [single] : [];
}

export function getFacetValues(
  data: Record<string, unknown> | null | undefined,
  key: string
): string[] {
  return fieldStrings(data, key);
}

export function getSectionFacetValues(
  entry: SectionEntry,
  key: string,
  preset: CardPreset
): string[] {
  if (preset !== 'custom-card') {
    return getFacetValues(entry.data, key);
  }
  const tags = entry.data?.tags;
  return getFacetValues(
    tags && typeof tags === 'object' && !Array.isArray(tags)
      ? (tags as Record<string, unknown>)
      : null,
    key
  );
}

export function getAliases(entry: SectionEntry): string[] {
  return fieldStrings(entry.data, 'aliases');
}

export function entryMatchesQuery(entry: SectionEntry, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }
  const tags = entry.data?.tags;
  const tagValues =
    tags && typeof tags === 'object' && !Array.isArray(tags)
      ? Object.values(tags as Record<string, unknown>).flatMap((value) =>
          Array.isArray(value) ? value.map(asString).filter((item): item is string => item !== null) : []
        )
      : [];
  return [
    entry.name,
    asString(entry.data?.description) ?? '',
    ...getAliases(entry),
    ...tagValues
  ].some((value) =>
    value.toLowerCase().includes(normalized)
  );
}

function matchesFacets(
  data: Record<string, unknown> | null | undefined,
  key: string,
  selected: string[] | undefined
): boolean {
  if (!selected || selected.length === 0) {
    return true;
  }
  const values = getFacetValues(data, key);
  return values.some((value) => selected.includes(value));
}

function matchesRange(
  value: number | null,
  range: NumericRange | undefined
): boolean {
  if (!range || (range.min === null && range.max === null)) {
    return true;
  }
  if (value === null) {
    return false;
  }
  if (range.min !== null && value < range.min) {
    return false;
  }
  if (range.max !== null && value > range.max) {
    return false;
  }
  return true;
}

function foundedYear(data: Record<string, unknown> | null | undefined): number | null {
  const founded = data?.founded;
  if (founded && typeof founded === 'object' && !Array.isArray(founded)) {
    return asNumber((founded as Record<string, unknown>).year);
  }
  return asNumber(founded);
}

export function filterSectionEntries(
  entries: SectionEntry[],
  preset: CardPreset,
  query: string,
  filters: EntryFilters
): SectionEntry[] {
  return entries.filter((entry) => {
    if (!entryMatchesQuery(entry, query)) {
      return false;
    }
    if (preset === 'character') {
      if (!matchesFacets(entry.data, 'hometown', filters.facets.hometown)) {
        return false;
      }
      if (!matchesFacets(entry.data, 'location', filters.facets.location)) {
        return false;
      }
      if (!matchesFacets(entry.data, 'factions', filters.facets.factions)) {
        return false;
      }
      return matchesRange(asNumber(entry.data?.age), filters.ranges.age);
    }
    if (preset === 'custom-card') {
      return Object.entries(filters.facets).every(([key, selected]) =>
        matchesFacets(
          entry.data?.tags && typeof entry.data.tags === 'object' && !Array.isArray(entry.data.tags)
            ? (entry.data.tags as Record<string, unknown>)
            : null,
          key,
          selected
        )
      );
    }
    if (!matchesFacets(entry.data, 'continent', filters.facets.continent)) {
      return false;
    }
    if (!matchesFacets(entry.data, 'status', filters.facets.status)) {
      return false;
    }
    if (!matchesFacets(entry.data, 'stance', filters.facets.stance)) {
      return false;
    }
    if (!matchesRange(foundedYear(entry.data), filters.ranges.founded)) {
      return false;
    }
    return matchesRange(asNumber(entry.data?.population), filters.ranges.population);
  });
}

export function sortSectionEntries(entries: SectionEntry[]): SectionEntry[] {
  return [...entries].sort((a, b) => collator.compare(a.name, b.name));
}

export function formatAge(data: Record<string, unknown> | null | undefined): string {
  const label = asString(data?.ageLabel);
  if (label) {
    return label;
  }
  const age = asNumber(data?.age);
  return age === null ? '' : `${age} 岁`;
}

export function formatBirthday(data: Record<string, unknown> | null | undefined): string {
  const birthday = data?.birthday;
  if (!birthday || typeof birthday !== 'object' || Array.isArray(birthday)) {
    return '';
  }
  const value = birthday as Record<string, unknown>;
  const parts: string[] = [];
  const calendar = asString(value.calendar);
  const year = asString(value.year);
  const month = asString(value.month);
  const day = asString(value.day);
  if (calendar) {
    parts.push(calendar);
  }
  if (year) {
    parts.push(`${year} 年`);
  }
  if (month) {
    parts.push(`${month} 月`);
  }
  if (day) {
    parts.push(`${day} 日`);
  }
  return parts.join(' ');
}

function trimDecimal(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

export function formatPopulation(value: unknown): string {
  const population = asNumber(value);
  if (population === null) {
    return '';
  }
  const absolute = Math.abs(population);
  if (absolute >= 100_000_000) {
    return `${trimDecimal(population / 100_000_000)} 亿`;
  }
  if (absolute >= 10_000) {
    return `${trimDecimal(population / 10_000)} 万`;
  }
  return population.toLocaleString('zh-CN');
}

export function formatTagline(data: Record<string, unknown> | null | undefined): string {
  return asString(data?.tagline) ?? '';
}

export function formatStatus(data: Record<string, unknown> | null | undefined): string {
  return asString(data?.status) ?? '';
}
