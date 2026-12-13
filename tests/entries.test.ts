import { describe, expect, it } from 'vitest';
import {
  filterSectionEntries,
  formatAge,
  formatBirthday,
  formatPopulation,
  getFacetValues,
  getSectionFacetValues,
  sortSectionEntries,
  type EntryFilters
} from '../src/shared/entries';
import type { SectionEntry } from '../src/shared/types';

function entry(
  name: string,
  data: Record<string, unknown>,
  overrides: Partial<SectionEntry> = {}
): SectionEntry {
  return {
    path: `Character/${name}`,
    dirName: name,
    basePath: `Character/${name}/基础档案.md`,
    baseExists: true,
    name,
    data,
    error: null,
    avatarPath: null,
    ...overrides
  };
}

function filters(
  facets: Record<string, string[]> = {},
  ranges: EntryFilters['ranges'] = {}
): EntryFilters {
  return { facets, ranges };
}

describe('card entries', () => {
  const entries = [
    entry('浅紫', {
      name: '浅紫',
      gender: '女性',
      age: 18,
      birthday: { calendar: '承明历', year: '62', month: 11, day: 6 },
      hometown: '星月湾',
      location: '星月湾',
      factions: ['主角团', '雷云科技'],
      aliases: ['小狐狸']
    }),
    entry('阿岚', {
      name: '阿岚',
      age: 31,
      hometown: '北港',
      location: '星月湾',
      factions: ['主角团']
    }),
    entry('无龄', {
      name: '无龄',
      hometown: '星月湾',
      location: '北港',
      factions: []
    })
  ];

  it('searches names and aliases', () => {
    expect(filterSectionEntries(entries, 'character', '小狐狸', filters())).toHaveLength(1);
    expect(filterSectionEntries(entries, 'character', '星月', filters())).toHaveLength(0);
    expect(filterSectionEntries(entries, 'character', '浅', filters())[0]?.name).toBe('浅紫');
  });

  it('combines facets with OR inside a field and AND across fields', () => {
    const result = filterSectionEntries(
      entries,
      'character',
      '',
      filters({ hometown: ['星月湾'], location: ['北港'] })
    );
    expect(result.map((item) => item.name)).toEqual(['无龄']);

    const either = filterSectionEntries(
      entries,
      'character',
      '',
      filters({ factions: ['雷云科技', '不存在'] })
    );
    expect(either.map((item) => item.name)).toEqual(['浅紫']);
  });

  it('excludes entries without age when an age range is active', () => {
    const result = filterSectionEntries(
      entries,
      'character',
      '',
      filters({}, { age: { min: 18, max: 30 } })
    );
    expect(result.map((item) => item.name)).toEqual(['浅紫']);
  });

  it('filters cities by facets, year and population', () => {
    const cities = [
      entry(
        '星月湾',
        {
          name: '星月湾',
          continent: '承明大陆',
          status: '一线',
          stance: ['中立', '商业'],
          founded: { year: '-2230' },
          population: 4_320_000
        },
        { path: 'City/星月湾', basePath: 'City/星月湾/基础档案.md' }
      ),
      entry(
        '北港',
        {
          name: '北港',
          continent: '北境',
          status: '二线',
          stance: ['军事'],
          founded: { year: '120' },
          population: 80_000
        },
        { path: 'City/北港', basePath: 'City/北港/基础档案.md' }
      )
    ];

    expect(filterSectionEntries(cities, 'city', '', filters({ stance: ['商业'] }))).toHaveLength(1);
    expect(
      filterSectionEntries(cities, 'city', '', filters({}, { founded: { min: 0, max: null } }))
    ).toHaveLength(1);
    expect(
      filterSectionEntries(
        cities,
        'city',
        '',
        filters({}, { population: { min: 100_000, max: null } })
      )
    ).toHaveLength(1);
  });

  it('formats card metadata', () => {
    const data = entries[0]?.data;
    expect(formatAge(data)).toBe('18 岁');
    expect(formatBirthday(data)).toBe('承明历 62 年 11 月 6 日');
    expect(formatPopulation(4_320_000)).toBe('432 万');
    expect(formatPopulation(120_000_000)).toBe('1.2 亿');
    expect(formatPopulation(3200)).toBe('3,200');
    expect(getFacetValues(data, 'factions')).toEqual(['主角团', '雷云科技']);
  });

  it('sorts card entries by display name', () => {
    expect(sortSectionEntries(entries).map((item) => item.name)).toEqual([
      '阿岚',
      '浅紫',
      '无龄'
    ]);
  });

  it('filters generic cards by configured tag groups', () => {
    const cards = [
      entry('银塔', { title: '银塔', tags: { tag_1: ['研究'], tag_2: ['北境'] } }),
      entry('镜港', { title: '镜港', tags: { tag_1: ['贸易'], tag_2: ['北境'] } })
    ];

    expect(
      filterSectionEntries(cards, 'custom-card', '', filters({ tag_1: ['研究'] }))
        .map((item) => item.name)
    ).toEqual(['银塔']);
    expect(
      filterSectionEntries(
        cards,
        'custom-card',
        '',
        filters({ tag_1: ['研究'], tag_2: ['南境'] })
      )
    ).toHaveLength(0);
    expect(getSectionFacetValues(cards[0]!, 'tag_1', 'custom-card')).toEqual(['研究']);
    expect(getSectionFacetValues(cards[0]!, 'tag_2', 'custom-card')).toEqual(['北境']);
  });
});
