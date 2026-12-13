import type { SectionFacetGroup } from './types';

export const SECTION_ICON_OPTIONS = [
  { id: 'BookOpen', label: '文档' },
  { id: 'FolderTree', label: '文件夹' },
  { id: 'ScrollText', label: '卷轴' },
  { id: 'Users', label: '人物' },
  { id: 'Building2', label: '建筑' },
  { id: 'Map', label: '地图' },
  { id: 'Clock3', label: '时间' },
  { id: 'Compass', label: '罗盘' },
  { id: 'Sparkles', label: '灵感' },
  { id: 'FlaskConical', label: '研究' },
  { id: 'Swords', label: '组织' },
  { id: 'Archive', label: '档案' }
] as const;

export type SectionIconId = (typeof SECTION_ICON_OPTIONS)[number]['id'];

export function isSectionIconId(value: unknown): value is SectionIconId {
  return SECTION_ICON_OPTIONS.some((option) => option.id === value);
}

export function normalizeFacetGroups(labels: string[]): SectionFacetGroup[] {
  return labels
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label, index) => ({ id: `tag_${index + 1}`, label }));
}
