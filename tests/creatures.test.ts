import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CREATURE_LEVELS,
  collectCreatureSpecies,
  creatureAncestorPaths,
  creatureSpeciesMatchesLevels,
  creatureSpeciesMatchesQuery,
  creatureTaxonNames,
  creatureTreeLevelCounts,
  filterCreatureTree,
  normalizeCreatureLevels
} from '../src/shared/creatures';
import type { CreatureSpeciesNode, CreatureTaxonNode } from '../src/shared/types';

function species(
  path: string,
  name: string,
  taxonPath: string[],
  aliases: string[] = []
): CreatureSpeciesNode {
  return {
    kind: 'species',
    path,
    basePath: `${path}/基础档案.md`,
    dirName: name,
    depth: taxonPath.length,
    taxonPath,
    name,
    aliases,
    summary: '',
    imagePath: null,
    habitat: '',
    diet: '',
    size: '',
    danger: '',
    tags: [],
    baseExists: true,
    error: null,
    warnings: []
  };
}

function taxon(
  path: string,
  name: string,
  depth: number,
  children: CreatureTaxonNode['children']
): CreatureTaxonNode {
  const speciesCount = children.reduce(
    (total, child) => total + (child.kind === 'species' ? 1 : child.speciesCount),
    0
  );
  const taxonCount = children.reduce(
    (total, child) => total + (child.kind === 'taxon' ? 1 + child.taxonCount : 0),
    0
  );
  return {
    kind: 'taxon',
    path,
    name,
    depth,
    notePath: `${path}/_taxon.md`,
    noteExists: true,
    summary: '',
    error: null,
    children,
    speciesCount,
    taxonCount
  };
}

function fixture(): CreatureTaxonNode {
  return taxon('生物', '生物', 0, [
    taxon('生物/动物界', '动物界', 1, [
      taxon('生物/动物界/猫科', '猫科', 2, [
        species('生物/动物界/猫科/家猫', '家猫', ['动物界', '猫科', '家猫'], ['猫咪']),
        species('生物/动物界/猫科/野猫', '野猫', ['动物界', '猫科', '野猫'])
      ]),
      taxon('生物/动物界/犬科', '犬科', 2, [
        species('生物/动物界/犬科/家犬', '家犬', ['动物界', '犬科', '家犬'], ['狗'])
      ])
    ]),
    taxon('生物/植物界', '植物界', 1, [])
  ]);
}

describe('creature taxonomy helpers', () => {
  it('normalizes seven level names and falls back to defaults', () => {
    expect(normalizeCreatureLevels([' 域 ', '界', '门', '纲', '目', '科', '属'])).toEqual([
      '域',
      '界',
      '门',
      '纲',
      '目',
      '科',
      '属'
    ]);
    expect(normalizeCreatureLevels(['界', '门'])).toEqual([...DEFAULT_CREATURE_LEVELS]);
    expect(normalizeCreatureLevels(['界', '门', '纲', '目', '科', '属', '  '])).toEqual([
      ...DEFAULT_CREATURE_LEVELS
    ]);
  });

  it('collects taxon names and counts by level', () => {
    const tree = fixture();
    const all = collectCreatureSpecies(tree);
    expect(all.map((item) => item.name)).toEqual(['家猫', '家犬', '野猫']);
    expect(creatureTaxonNames(all, 0)).toEqual(['动物界']);
    expect(creatureTaxonNames(all, 1)).toEqual(['猫科', '犬科']);
    expect(
      creatureTreeLevelCounts(tree, [...DEFAULT_CREATURE_LEVELS], all.length).map(
        (item) => item.count
      )
    ).toEqual([2, 2, 0, 0, 0, 0, 3]);
  });

  it('matches species by name, alias and level selection', () => {
    const cat = species('生物/猫', '家猫', ['动物界', '猫科', '家猫'], ['猫咪']);
    expect(creatureSpeciesMatchesQuery(cat, '家猫')).toBe(true);
    expect(creatureSpeciesMatchesQuery(cat, '猫咪')).toBe(true);
    expect(creatureSpeciesMatchesQuery(cat, '野猫')).toBe(false);
    expect(creatureSpeciesMatchesLevels(cat, { 0: '动物界' })).toBe(true);
    expect(creatureSpeciesMatchesLevels(cat, { 1: '犬科' })).toBe(false);
    expect(creatureSpeciesMatchesLevels(cat, { 0: '动物界', 1: '猫科' })).toBe(true);
    const renamed = {
      ...cat,
      name: '猫咪',
      taxonPath: ['动物界', '猫科', '目录三', '目录四', '目录五', '目录六', '家猫目录']
    };
    expect(creatureTaxonNames([renamed], 6)).toEqual(['猫咪']);
    expect(creatureSpeciesMatchesLevels(renamed, { 6: '猫咪' })).toBe(true);
    expect(creatureSpeciesMatchesLevels(renamed, { 6: '家猫目录' })).toBe(false);
  });

  it('filters the tree and keeps matching ancestors and counts', () => {
    const filtered = filterCreatureTree(fixture(), (item) => item.name === '家猫');
    expect(filtered).not.toBeNull();
    expect(filtered?.speciesCount).toBe(1);
    expect(filtered?.taxonCount).toBe(2);
    expect(filtered?.children).toHaveLength(1);
    const kingdom = filtered?.children[0];
    expect(kingdom?.kind).toBe('taxon');
    if (kingdom?.kind === 'taxon') {
      expect(kingdom.name).toBe('动物界');
      expect(kingdom.speciesCount).toBe(1);
      expect(kingdom.children[0]?.kind).toBe('taxon');
    }
    expect(filterCreatureTree(fixture(), () => false)).toBeNull();
  });

  it('derives expandable ancestor paths from a file path', () => {
    expect(
      creatureAncestorPaths('生物/动物界/猫科/家猫/基础档案.md', '生物')
    ).toEqual(['生物', '生物/动物界', '生物/动物界/猫科', '生物/动物界/猫科/家猫']);
    expect(creatureAncestorPaths('其他/文件.md', '生物')).toEqual([]);
    expect(
      creatureAncestorPaths('生物/动物界/猫科/_taxon.md', '生物')
    ).toEqual(['生物', '生物/动物界', '生物/动物界/猫科']);
  });
});