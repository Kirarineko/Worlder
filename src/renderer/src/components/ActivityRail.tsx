import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Building2,
  FolderTree,
  Bug,
  Clock3,
  GitBranch,
  LayoutGrid,
  Map,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Users,
  ScrollText,
  Compass,
  Sparkles,
  FlaskConical,
  Swords,
  Archive
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { SectionPreset, WorldInfo } from '@shared/types';
import type { SectionIconId } from '@shared/sections';
import type { Panel } from '../state/types';

const EXPAND_MS = 200;
const FADE_MS = 120;

const PRESET_ICONS: Partial<Record<SectionPreset, LucideIcon>> = {
  basic: BookOpen,
  character: Users,
  city: Building2,
  history: Clock3,
  creature: Bug,
  map: Map
};

const CUSTOM_ICONS: Record<SectionIconId, LucideIcon> = {
  BookOpen,
  FolderTree,
  ScrollText,
  Users,
  Building2,
  Map,
  Clock3,
  Compass,
  Sparkles,
  FlaskConical,
  Swords,
  Archive
};

function countLabel(section: WorldInfo['sections'][number]): string {
  if (!section.exists) {
    return '目录缺失';
  }
  if (section.preset === 'character') {
    return `${section.entryCount} 个角色`;
  }
  if (section.preset === 'city') {
    return `${section.entryCount} 座城市`;
  }
  if (section.preset === 'history') {
    return `${section.entryCount} 个事件`;
  }
  if (section.preset === 'creature') {
    return `${section.entryCount} 个物种`;
  }
  if (section.preset === 'map') {
    return `${section.entryCount} 张地图`;
  }
  if (section.preset === 'custom-card') {
    return `${section.entryCount} 个条目`;
  }
  if (section.preset === 'custom-timeline') {
    return `${section.entryCount} 个事件`;
  }
  return `${section.entryCount} 个文件`;
}

function sectionIcon(section: WorldInfo['sections'][number]): LucideIcon {
  return (section.icon && CUSTOM_ICONS[section.icon as SectionIconId]) ||
    PRESET_ICONS[section.preset] ||
    BookOpen;
}

interface Props {
  world: WorldInfo;
  wide: boolean;
  panel: Panel;
  activeSectionId: string | null;
  changeCount: number;
  onSelectSection: (id: string) => void;
  onGoHome: () => void;
  onOpenSearch: () => void;
  onCreateSection: () => void;
  onOpenGit: () => void;
  onOpenSettings: () => void;
}

export function ActivityRail({
  world,
  wide,
  panel,
  activeSectionId,
  changeCount,
  onSelectSection,
  onGoHome,
  onOpenSearch,
  onCreateSection,
  onOpenGit,
  onOpenSettings
}: Props) {
  const [visualWide, setVisualWide] = useState(wide);
  const [contentWide, setContentWide] = useState(wide);
  const [leaving, setLeaving] = useState(false);
  const contentWideRef = useRef(wide);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (wide) {
      setLeaving(false);
      setVisualWide(true);
      if (!contentWideRef.current) {
        timerRef.current = window.setTimeout(() => {
          contentWideRef.current = true;
          setContentWide(true);
        }, EXPAND_MS);
      }
    } else if (contentWideRef.current) {
      setLeaving(true);
      timerRef.current = window.setTimeout(() => {
        contentWideRef.current = false;
        setContentWide(false);
        setLeaving(false);
        setVisualWide(false);
      }, FADE_MS);
    } else {
      setLeaving(false);
      setVisualWide(false);
    }
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [wide]);

  const navItems = [
    { id: 'search' as const, label: '搜索', icon: Search, onClick: onOpenSearch },
    { id: 'git' as const, label: 'Git', icon: GitBranch, onClick: onOpenGit },
    { id: 'settings' as const, label: '设置', icon: Settings, onClick: onOpenSettings }
  ];

  return (
    <nav
      className={`rail ${visualWide ? 'wide' : 'narrow'}${leaving ? ' text-leaving' : ''}`}
      aria-label="主导航"
    >
      {contentWide ? (
        <>
          <div className="rail-heading">
            <div>
              <div className="rail-world-title" title={world.title}>
                {world.title}
              </div>
            </div>
            <button
              type="button"
              className="icon-button"
              title="收起侧栏"
              onClick={onGoHome}
            >
              <PanelLeftClose size={16} />
            </button>
          </div>
          <div className="rail-sections">
            {world.sections.map((section) => {
              const Icon = sectionIcon(section);
              const active = panel === 'section' && activeSectionId === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  className={`rail-row ${active ? 'active' : ''} ${
                    section.implemented ? '' : 'muted'
                  }`}
                  onClick={() => onSelectSection(section.id)}
                  title={section.implemented ? section.title : '这个板块还没有实现'}
                >
                  <span className="rail-row-icon">
                    <Icon size={19} />
                  </span>
                  <span className="rail-row-main">
                    <span className="rail-row-title">{section.title}</span>
                    <span className="rail-row-sub">
                      {countLabel(section)}
                      {!section.implemented && ' · 待实现'}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="rail-spacer" />
          <div className="rail-sections">
            <button
              type="button"
              className="rail-row compact"
              title="新建板块"
              onClick={onCreateSection}
            >
              <span className="rail-row-icon"><Plus size={20} /></span>
              <span className="rail-row-main"><span className="rail-row-title">新建板块</span></span>
            </button>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = panel === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`rail-row compact ${active ? 'active' : ''}`}
                  onClick={item.onClick}
                >
                  <span className="rail-row-icon">
                    <Icon size={20} />
                  </span>
                  <span className="rail-row-main">
                    <span className="rail-row-title">{item.label}</span>
                    {item.id === 'git' && changeCount > 0 && (
                      <span className="rail-badge">{changeCount}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <button
            type="button"
            className={`rail-icon ${panel === 'home' ? 'active' : ''}`}
            title="世界概览"
            onClick={onGoHome}
          >
            <LayoutGrid size={18} />
          </button>
          <div className="rail-separator" />
          <div className="rail-icons">
            {world.sections.map((section) => {
              const Icon = sectionIcon(section);
              const active = panel === 'section' && activeSectionId === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  className={`rail-icon ${active ? 'active' : ''} ${
                    section.implemented ? '' : 'muted'
                  }`}
                  title={section.title}
                  onClick={() => onSelectSection(section.id)}
                >
                  <Icon size={19} />
                </button>
              );
            })}
          </div>
          <div className="rail-spacer" />
          <div className="rail-icons">
            <button
              type="button"
              className="rail-icon"
              title="新建板块"
              onClick={onCreateSection}
            >
              <Plus size={20} />
            </button>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`rail-icon ${panel === item.id ? 'active' : ''}`}
                  title={item.label}
                  onClick={item.onClick}
                >
                  <Icon size={20} />
                  {item.id === 'git' && changeCount > 0 && <span className="rail-dot" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </nav>
  );
}
