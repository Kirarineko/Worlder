import type {
  CreatureNode,
  CreatureSpeciesNode,
  CreatureTaxonNode
} from './types';

export const DEFAULT_CREATURE_LEVELS = ['界', '门', '纲', '目', '科', '属', '种'] as const;

export const CREATURE_FACETS = [
  { key: 'habitat', label: '栖息地' },
  { key: 'diet', label: '食性' },
  { key: 'size', label: '体型' },
  { key: 'danger', label: '危险度' },
  { key: 'tags', label: '标签' }
] as const;

export type CreatureFacetKey = (typeof CREATURE_FACETS)[number]['key'];
export type CreatureFacetFilters = Partial<Record<CreatureFacetKey, string[]>>;

const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });

export function creatureFacetValues(
  species: CreatureSpeciesNode,
  key: CreatureFacetKey
): string[] {
  if (key === 'tags') {
    return species.tags.filter((item) => item.trim().length > 0);
  }
  const value = species[key];
  return value.trim().length > 0 ? [value] : [];
}

export function creatureFacetOptions(
  species: CreatureSpeciesNode[]
): Record<CreatureFacetKey, string[]> {
  const result = Object.fromEntries(
    CREATURE_FACETS.map((facet) => [facet.key, new Set<string>()])
  ) as Record<CreatureFacetKey, Set<string>>;
  for (const item of species) {
    for (const facet of CREATURE_FACETS) {
      for (const value of creatureFacetValues(item, facet.key)) {
        result[facet.key].add(value);
      }
    }
  }
  return Object.fromEntries(
    CREATURE_FACETS.map((facet) => [
      facet.key,
      [...result[facet.key]].sort((a, b) => collator.compare(a, b))
    ])
  ) as Record<CreatureFacetKey, string[]>;
}

export function creatureSpeciesMatchesFacets(
  species: CreatureSpeciesNode,
  filters: CreatureFacetFilters
): boolean {
  for (const facet of CREATURE_FACETS) {
    const selected = filters[facet.key];
    if (!selected || selected.length === 0) {
      continue;
    }
    const values = creatureFacetValues(species, facet.key);
    if (!values.some((value) => selected.includes(value))) {
      return false;
    }
  }
  return true;
}

export function normalizeCreatureLevels(levels: readonly string[] | null | undefined): string[] {
  if (!levels || levels.length !== DEFAULT_CREATURE_LEVELS.length) {
    return [...DEFAULT_CREATURE_LEVELS];
  }
  const normalized = levels.map((level) => level.trim());
  if (normalized.some((level) => level.length === 0)) {
    return [...DEFAULT_CREATURE_LEVELS];
  }
  return normalized;
}

export function creatureTreeLevelCounts(
  tree: CreatureTaxonNode,
  levels: readonly string[],
  speciesCount: number
): Array<{ level: string; count: number }> {
  const counts = new Array<number>(levels.length).fill(0);
  const visit = (node: CreatureTaxonNode): void => {
    for (const child of node.children) {
      if (child.kind !== 'taxon') {
        continue;
      }
      if (child.depth >= 1 && child.depth <= 6) {
        counts[child.depth - 1] = (counts[child.depth - 1] ?? 0) + 1;
      }
      visit(child);
    }
  };
  visit(tree);
  const last = levels.length - 1;
  if (last >= 0) {
    counts[last] = speciesCount;
  }
  return levels.map((level, index) => ({
    level,
    count: counts[index] ?? 0
  }));
}

export function creatureSpeciesMatchesQuery(
  species: CreatureSpeciesNode,
  query: string
): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }
  return [species.name, ...species.aliases].some((value) =>
    value.toLowerCase().includes(normalized)
  );
}

function summarize(nodes: CreatureNode[]): { speciesCount: number; taxonCount: number } {
  let speciesCount = 0;
  let taxonCount = 0;
  for (const node of nodes) {
    if (node.kind === 'species') {
      speciesCount += 1;
    } else {
      speciesCount += node.speciesCount;
      taxonCount += 1 + node.taxonCount;
    }
  }
  return { speciesCount, taxonCount };
}

export function filterCreatureTree(
  node: CreatureTaxonNode,
  predicate: (species: CreatureSpeciesNode) => boolean
): CreatureTaxonNode | null {
  const children: CreatureNode[] = [];
  for (const child of node.children) {
    if (child.kind === 'species') {
      if (predicate(child)) {
        children.push(child);
      }
      continue;
    }
    const filtered = filterCreatureTree(child, predicate);
    if (filtered) {
      children.push(filtered);
    }
  }
  if (children.length === 0) {
    return null;
  }
  return {
    ...node,
    children,
    ...summarize(children)
  };
}

export function collectCreatureSpecies(node: CreatureTaxonNode): CreatureSpeciesNode[] {
  const result: CreatureSpeciesNode[] = [];
  const visit = (current: CreatureTaxonNode): void => {
    for (const child of current.children) {
      if (child.kind === 'species') {
        result.push(child);
      } else {
        visit(child);
      }
    }
  };
  visit(node);
  return result.sort((a, b) => collator.compare(a.name, b.name));
}

export function creaturePathLabel(species: CreatureSpeciesNode): string {
  return species.taxonPath.join(' / ');
}

export function creatureAncestorPaths(path: string, sectionPath: string): string[] {
  if (path !== sectionPath && !path.startsWith(`${sectionPath}/`)) {
    return [];
  }
  const rest = path === sectionPath ? '' : path.slice(sectionPath.length + 1);
  const parts = rest.split('/').filter(Boolean);
  const result = [sectionPath];
  let current = sectionPath;
  for (const part of parts) {
    if (part.toLowerCase().endsWith('.md') || part.toLowerCase().endsWith('_taxon.md')) {
      break;
    }
    current = `${current}/${part}`;
    result.push(current);
  }
  return result;
}