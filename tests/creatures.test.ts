import { describe, expect, it } from 'vitest';
import {
  CREATURE_FACETS,
  DEFAULT_CREATURE_LEVELS,
  collectCreatureSpecies,
  creatureAncestorPaths,
  creatureFacetOptions,
  creatureFacetValues,
  creatureSpeciesMatchesFacets,
  creatureSpeciesMatchesQuery,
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

function withTraits(
  node: CreatureSpeciesNode,
  traits: Partial<CreatureSpeciesNode>
): CreatureSpeciesNode {
  return { ...node, ...traits };
}

function fixture(): CreatureTaxonNode {
  return taxon('生物', '生物', 0, [
    taxon('生物/动物界', '动物界', 1, [
      taxon('生物/动物界/猫科', '猫科', 2, [
        withTraits(
          species('生物/动物界/猫科/家猫', '家猫', ['动物界', '猫科', '家猫'], ['猫咪']),
          {
            habitat: '城市与村落',
            diet: '肉食',
            size: '小型',
            danger: '低',
            tags: ['常见', '伴侣动物']
          }
        ),
        withTraits(
          species('生物/动物界/猫科/野猫', '野猫', ['动物界', '猫科', '野猫']),
          {
            habitat: '林缘与荒野',
            diet: '肉食',
            size: '小型',
            danger: '中',
            tags: ['野生']
          }
        )
      ]),
      taxon('生物/动物界/犬科', '犬科', 2, [
        withTraits(
          species('生物/动物界/犬科/家犬', '家犬', ['动物界', '犬科', '家犬'], ['狗']),
          {
            habitat: '城市与村落',
            diet: '杂食',
            size: '中型',
            danger: '低',
            tags: ['常见', '伴侣动物']
          }
        )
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

  it('counts taxa by level', () => {
    const tree = fixture();
    const all = collectCreatureSpecies(tree);
    expect(all.map((item) => item.name)).toEqual(['家猫', '家犬', '野猫']);
    expect(
      creatureTreeLevelCounts(tree, [...DEFAULT_CREATURE_LEVELS], all.length).map(
        (item) => item.count
      )
    ).toEqual([2, 2, 0, 0, 0, 0, 3]);
  });

  it('builds facet options from habitat, diet, size, danger and tags', () => {
    const all = collectCreatureSpecies(fixture());
    const options = creatureFacetOptions(all);
    expect(CREATURE_FACETS.map((facet) => facet.key)).toEqual([
      'habitat',
      'diet',
      'size',
      'danger',
      'tags'
    ]);
    expect(options.habitat).toEqual(
      expect.arrayContaining(['城市与村落', '林缘与荒野'])
    );
    expect(options.diet).toEqual(expect.arrayContaining(['肉食', '杂食']));
    expect(options.size).toEqual(expect.arrayContaining(['小型', '中型']));
    expect(options.danger).toEqual(expect.arrayContaining(['低', '中']));
    expect(options.tags).toEqual(
      expect.arrayContaining(['常见', '伴侣动物', '野生'])
    );
    expect(options.tags.filter((item) => item === '常见')).toHaveLength(1);
  });

  it('matches species by name, alias and facet filters', () => {
    const cat = withTraits(
      species('生物/猫', '家猫', ['动物界', '猫科', '家猫'], ['猫咪']),
      {
        habitat: '城市与村落',
        diet: '肉食',
        size: '小型',
        danger: '低',
        tags: ['常见', '伴侣动物']
      }
    );
    expect(creatureSpeciesMatchesQuery(cat, '家猫')).toBe(true);
    expect(creatureSpeciesMatchesQuery(cat, '猫咪')).toBe(true);
    expect(creatureSpeciesMatchesQuery(cat, '野猫')).toBe(false);
    expect(creatureFacetValues(cat, 'habitat')).toEqual(['城市与村落']);
    expect(creatureFacetValues(cat, 'tags')).toEqual(['常见', '伴侣动物']);
    expect(creatureSpeciesMatchesFacets(cat, { habitat: ['城市与村落'] })).toBe(true);
    expect(creatureSpeciesMatchesFacets(cat, { habitat: ['林缘与荒野'] })).toBe(false);
    expect(
      creatureSpeciesMatchesFacets(cat, { diet: ['肉食'], size: ['小型'] })
    ).toBe(true);
    expect(
      creatureSpeciesMatchesFacets(cat, { danger: ['低'], habitat: ['林缘与荒野'] })
    ).toBe(false);
    expect(creatureSpeciesMatchesFacets(cat, { tags: ['野生', '常见'] })).toBe(true);
    expect(
      creatureSpeciesMatchesFacets(cat, { tags: ['野生'], diet: ['杂食'] })
    ).toBe(false);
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