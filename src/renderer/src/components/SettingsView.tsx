import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  FolderOpen,
  GitBranch,
  Info,
  Layers,
  Loader2,
  LogOut,
  MousePointer2,
  RotateCcw,
  Save,
  Trash2,
  Type
} from 'lucide-react';
import type {
  AppVersions,
  GitIdentity,
  GitRuntimeInfo,
  GitStatusData,
  WorldInfo
} from '@shared/types';
import { formatAppVersion } from '@shared/version';
import { DEFAULT_CREATURE_LEVELS } from '@shared/creatures';
import { AssistantSettingsPanel } from './AssistantSettingsPanel';

interface Props {
  world: WorldInfo;
  versions: AppVersions | null;
  platform: string;
  gitVersion: string | null;
  gitExecutable: string;
  gitExecutablePreference: string;
  gitStatus: GitStatusData | null;
  identity: GitIdentity | null;
  onUpdateWorldTitle: (title: string) => Promise<boolean>;
  onUpdateSectionTitle: (sectionId: string, title: string) => Promise<boolean>;
  onDeleteSection: (sectionId: string) => void;
  onUpdateCreatureLevels: (sectionId: string, levels: string[]) => Promise<boolean>;
  onRevealWorld: () => void;
  onOpenWorld: () => void;
  onCloseWorld: () => void;
  onOpenGit: () => void;
  onInitGit: () => Promise<boolean>;
  onSetIdentity: (name: string, email: string) => Promise<boolean>;
  onSetGitExecutable: (executable: string) => Promise<GitRuntimeInfo>;
  editorFontSize: number;
  editorLineHeight: number;
  onEditorFontSizeChange: (value: number) => void;
  onEditorLineHeightChange: (value: number) => void;
  onResetEditorPreferences: () => void;
  tabsWheelReversed: boolean;
  onTabsWheelReversedChange: (value: boolean) => void;
}

export function SettingsView({
  world,
  versions,
  platform,
  gitVersion,
  gitExecutable,
  gitExecutablePreference,
  gitStatus,
  identity,
  onUpdateWorldTitle,
  onUpdateSectionTitle,
  onDeleteSection,
  onUpdateCreatureLevels,
  onRevealWorld,
  onOpenWorld,
  onCloseWorld,
  onOpenGit,
  onInitGit,
  onSetIdentity,
  onSetGitExecutable,
  editorFontSize,
  editorLineHeight,
  onEditorFontSizeChange,
  onEditorLineHeightChange,
  onResetEditorPreferences,
  tabsWheelReversed,
  onTabsWheelReversedChange
}: Props) {
  const [title, setTitle] = useState(world.title);
  const [sectionTitles, setSectionTitles] = useState<Record<string, string>>({});
  const [creatureLevels, setCreatureLevels] = useState<Record<string, string[]>>({});
  const [name, setName] = useState(identity?.name ?? '');
  const [email, setEmail] = useState(identity?.email ?? '');
  const [savingWorld, setSavingWorld] = useState(false);
  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [savingLevels, setSavingLevels] = useState<string | null>(null);
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [gitPath, setGitPath] = useState(gitExecutablePreference);
  const [savingGitPath, setSavingGitPath] = useState(false);

  useEffect(() => {
    setTitle(world.title);
  }, [world.title]);

  useEffect(() => {
    setSectionTitles(
      Object.fromEntries(world.sections.map((section) => [section.id, section.title]))
    );
  }, [world.sections]);

  useEffect(() => {
    setCreatureLevels(
      Object.fromEntries(
        world.sections
          .filter((section) => section.preset === 'creature')
          .map((section) => [
            section.id,
            [...(section.levels ?? DEFAULT_CREATURE_LEVELS)]
          ])
      )
    );
  }, [world.sections]);

  useEffect(() => {
    setName(identity?.name ?? '');
    setEmail(identity?.email ?? '');
  }, [identity]);

  useEffect(() => {
    setGitPath(gitExecutablePreference);
  }, [gitExecutablePreference]);

  const saveGitPath = (value: string) => {
    setSavingGitPath(true);
    void onSetGitExecutable(value)
      .then(() => setGitPath(value.trim()))
      .catch(() => undefined)
      .finally(() => setSavingGitPath(false));
  };

  const pickGitPath = () => {
    void window.worlder
      .gitPickExecutable()
      .then((path) => {
        if (path) {
          saveGitPath(path);
        }
      })
      .catch(() => undefined);
  };

  const isRepo = Boolean(gitStatus?.isRepo);

  return (
    <div className="settings-view">
      <div className="settings-inner">
        <header className="settings-header">
          <div className="home-eyebrow">设置</div>
          <h1 className="settings-title">世界与工作区</h1>
          <p className="settings-subtitle">这些设置只作用于当前世界和本地应用。</p>
        </header>

        <section className="settings-section">
          <div className="settings-section-head">
            <h2>
              <BookOpen size={16} />
              世界
            </h2>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">标题</span>
              <span className="field-hint">显示在标题栏和最近打开列表</span>
            </div>
            <div className="field-control">
              <input
                className="input"
                value={title}
                maxLength={120}
                onChange={(event) => setTitle(event.target.value)}
              />
              <button
                type="button"
                className="button primary"
                disabled={savingWorld || title.trim() === world.title || !title.trim()}
                onClick={() => {
                  setSavingWorld(true);
                  void onUpdateWorldTitle(title).finally(() => setSavingWorld(false));
                }}
              >
                {savingWorld ? <Loader2 size={13} className="spin" /> : <Save size={13} />}
                保存
              </button>
            </div>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">位置</span>
              <span className="field-hint">所有文档都在这个目录内</span>
            </div>
            <div className="field-control">
              <code className="path-box" title={world.root}>
                {world.root}
              </code>
              <button type="button" className="button" onClick={onRevealWorld}>
                <FolderOpen size={13} />
                打开
              </button>
            </div>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">切换</span>
              <span className="field-hint">打开另一个世界会先保存当前文档</span>
            </div>
            <div className="field-control">
              <button type="button" className="button" onClick={onOpenWorld}>
                <FolderOpen size={13} />
                打开另一个世界
              </button>
              <button type="button" className="button" onClick={onCloseWorld}>
                <LogOut size={13} />
                关闭当前世界
              </button>
            </div>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">版本</span>
              <span className="field-hint">worlder.json schema 1</span>
            </div>
            <div className="field-control">
              <span className="muted">每个板块一个目录, 显示名与预设分开。</span>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-section-head">
            <h2>板块</h2>
            <span className="muted">修改名称不会移动文件</span>
          </div>
          <div className="section-settings-list">
            {world.sections.map((section) => {
              const draftLevels = creatureLevels[section.id] ?? [...DEFAULT_CREATURE_LEVELS];
              const originalLevels = section.levels ?? DEFAULT_CREATURE_LEVELS;
              const levelsChanged = draftLevels.some(
                (level, index) => level.trim() !== originalLevels[index]
              );
              return (
                <div key={section.id} className="section-settings-item">
                  <div className="section-settings-row">
                    <div className="section-settings-main">
                      <span className="section-settings-title">{section.title}</span>
                      <span className="section-settings-path">
                        {section.path}
                        {!section.implemented && <span className="tag">待实现</span>}
                        {!section.exists && <span className="tag danger">目录缺失</span>}
                      </span>
                    </div>
                    <input
                      className="input compact-input"
                      value={sectionTitles[section.id] ?? section.title}
                      maxLength={120}
                      onChange={(event) =>
                        setSectionTitles((prev) => ({
                          ...prev,
                          [section.id]: event.target.value
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="button"
                      disabled={
                        savingSection === section.id ||
                        (sectionTitles[section.id] ?? section.title).trim() ===
                          section.title ||
                        !(sectionTitles[section.id] ?? section.title).trim()
                      }
                      onClick={() => {
                        setSavingSection(section.id);
                        void onUpdateSectionTitle(
                          section.id,
                          sectionTitles[section.id] ?? section.title
                        ).finally(() => setSavingSection(null));
                      }}
                    >
                      {savingSection === section.id ? (
                        <Loader2 size={13} className="spin" />
                      ) : (
                        <Check size={13} />
                      )}
                      保存
                    </button>
                    {section.preset.startsWith('custom-') && (
                      <button
                        type="button"
                        className="button danger"
                        title="删除自定义板块"
                        onClick={() => onDeleteSection(section.id)}
                      >
                        <Trash2 size={13} />
                        删除
                      </button>
                    )}
                  </div>
                  {section.preset === 'creature' && (
                    <div className="section-levels">
                      <div className="section-levels-head">
                        <Layers size={12} />
                        <span>分类层级</span>
                        <span className="section-levels-hint">
                          只影响显示, 不会移动现有目录
                        </span>
                      </div>
                      <div className="section-levels-grid">
                        {draftLevels.map((level, index) => (
                          <label className="section-level-field" key={`${section.id}-${index}`}>
                            <span className="section-level-index">{index + 1}</span>
                            <input
                              className="input"
                              value={level}
                              maxLength={24}
                              onChange={(event) =>
                                setCreatureLevels((prev) => {
                                  const next = [...(prev[section.id] ?? draftLevels)];
                                  next[index] = event.target.value;
                                  return { ...prev, [section.id]: next };
                                })
                              }
                            />
                          </label>
                        ))}
                      </div>
                      <div className="section-levels-actions">
                        <button
                          type="button"
                          className="button small"
                          disabled={
                            savingLevels === section.id ||
                            !levelsChanged ||
                            draftLevels.some((level) => !level.trim())
                          }
                          onClick={() => {
                            setSavingLevels(section.id);
                            void onUpdateCreatureLevels(
                              section.id,
                              draftLevels.map((level) => level.trim())
                            ).finally(() => setSavingLevels(null));
                          }}
                        >
                          {savingLevels === section.id ? (
                            <Loader2 size={12} className="spin" />
                          ) : (
                            <Check size={12} />
                          )}
                          保存层级
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-section-head">
            <h2>
              <Type size={16} />
              编辑器
            </h2>
            <button type="button" className="text-button" onClick={onResetEditorPreferences}>
              <RotateCcw size={12} />
              恢复默认
            </button>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">字体大小</span>
              <span className="field-hint">只影响 Markdown 原文编辑器</span>
            </div>
            <div className="field-control">
              <input
                className="range-input"
                type="range"
                min={11}
                max={24}
                step={1}
                value={editorFontSize}
                onChange={(event) => onEditorFontSizeChange(Number(event.target.value))}
              />
              <span className="value-pill">{editorFontSize} px</span>
            </div>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">行间距</span>
              <span className="field-hint">调整编辑器的行高</span>
            </div>
            <div className="field-control">
              <input
                className="range-input"
                type="range"
                min={1.2}
                max={2.4}
                step={0.05}
                value={editorLineHeight}
                onChange={(event) =>
                  onEditorLineHeightChange(Number(event.target.value))
                }
              />
              <span className="value-pill">{editorLineHeight.toFixed(2)}</span>
            </div>
          </div>
          <div
            className="editor-prefs-preview"
            style={{
              fontSize: `${editorFontSize}px`,
              lineHeight: editorLineHeight
            }}
          >
            <div>一枕黄粱千载意</div>
            <div>裁作新魂待故人</div>
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-section-head">
            <h2>
              <MousePointer2 size={16} />
              标签栏
            </h2>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">滚轮方向</span>
              <span className="field-hint">标签可横向滚动时生效</span>
            </div>
            <div className="field-control">
              <label className="checkbox settings-checkbox">
                <input
                  type="checkbox"
                  checked={tabsWheelReversed}
                  onChange={(event) =>
                    onTabsWheelReversedChange(event.target.checked)
                  }
                />
                <span>反转方向</span>
              </label>
              <span className="muted">
                默认滚轮向上时向右滚动, 开启后反向。
              </span>
            </div>
          </div>
        </section>

        <AssistantSettingsPanel />

        <section className="settings-section">
          <div className="settings-section-head">
            <h2>
              <GitBranch size={16} />
              Git
            </h2>
            <button type="button" className="text-button" onClick={onOpenGit}>
              打开 Git
            </button>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">Git 路径</span>
              <span className="field-hint">留空时自动检测 PATH 和常见安装位置</span>
            </div>
            <div className="field-control">
              <input
                className="input"
                value={gitPath}
                placeholder="自动检测"
                spellCheck={false}
                onChange={(event) => setGitPath(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !savingGitPath) {
                    saveGitPath(gitPath);
                  }
                }}
              />
              <button
                type="button"
                className="button"
                disabled={savingGitPath}
                onClick={pickGitPath}
              >
                <FolderOpen size={13} />
                选择
              </button>
              <button
                type="button"
                className="button primary"
                disabled={
                  savingGitPath || gitPath.trim() === gitExecutablePreference.trim()
                }
                onClick={() => saveGitPath(gitPath)}
              >
                {savingGitPath ? <Loader2 size={13} className="spin" /> : <Save size={13} />}
                保存
              </button>
            </div>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">可执行文件</span>
              <span className="field-hint">当前实际调用的 Git</span>
            </div>
            <div className="field-control">
              <code className="path-box" title={gitExecutable}>
                {gitExecutable}
              </code>
            </div>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">状态</span>
              <span className="field-hint">{gitVersion ?? '没有检测到 Git'}</span>
            </div>
            <div className="field-control">
              {isRepo ? (
                <span className="success-text">
                  <Check size={13} />
                  已初始化, 当前分支 {gitStatus?.branch ?? '未命名'}
                </span>
              ) : gitVersion ? (
                <>
                  <span className="muted">这个目录还不是 Git 仓库。</span>
                  <button
                    type="button"
                    className="button primary"
                    disabled={initializing}
                    onClick={() => {
                      setInitializing(true);
                      void onInitGit().finally(() => setInitializing(false));
                    }}
                  >
                    {initializing ? <Loader2 size={13} className="spin" /> : <GitBranch size={13} />}
                    初始化
                  </button>
                </>
              ) : (
                <span className="muted">没有检测到 Git. 可在上方指定 Git 可执行文件路径.</span>
              )}
            </div>
          </div>
          <div className="field-row">
            <div className="field-label-block">
              <span className="field-label">提交身份</span>
              <span className="field-hint">
                {identity?.nameSource === 'global' || identity?.emailSource === 'global'
                  ? '当前来自全局 Git 配置'
                  : '保存在这个仓库的本地配置'}
              </span>
            </div>
            <div className="field-control identity-control">
              <input
                className="input"
                placeholder="用户名"
                value={name}
                disabled={!isRepo}
                onChange={(event) => setName(event.target.value)}
              />
              <input
                className="input"
                placeholder="邮箱"
                value={email}
                disabled={!isRepo}
                onChange={(event) => setEmail(event.target.value)}
              />
              <button
                type="button"
                className="button"
                disabled={!isRepo || savingIdentity || !name.trim() || !email.trim()}
                onClick={() => {
                  setSavingIdentity(true);
                  void onSetIdentity(name, email).finally(() => setSavingIdentity(false));
                }}
              >
                {savingIdentity ? <Loader2 size={13} className="spin" /> : <Save size={13} />}
                保存
              </button>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-section-head">
            <h2>
              <Info size={16} />
              关于
            </h2>
          </div>
          <div className="about-grid">
            <span>Worlder</span>
            <span>{versions ? formatAppVersion(versions.app) : '1.0.0'}</span>
            <span>Electron</span>
            <span>{versions?.electron ?? '未知'}</span>
            <span>Chromium</span>
            <span>{versions?.chrome ?? '未知'}</span>
            <span>Node.js</span>
            <span>{versions?.node ?? '未知'}</span>
            <span>平台</span>
            <span>{platform}</span>
          </div>
          <p className="settings-note">
            当前版本包含基础, 角色, 城市, 生物, 历史和地图板块, 以及日历, Markdown 编辑, YAML 属性, 全文搜索, 本地 Git 和 AI 助手. 地图已支持底图, 多地图, 绘制, 地标, 区域与国界, 图层和子地图; 高级地图功能仍在继续完善.
          </p>
        </section>

        <section className="settings-section">
          <div className="settings-section-head">
            <h2>快捷键</h2>
          </div>
          <div className="shortcut-grid">
            <span>收起或展开侧栏</span>
            <span className="kbd">Ctrl+B</span>
            <span>全局搜索</span>
            <span className="kbd">Ctrl+Shift+F</span>
            <span>Git</span>
            <span className="kbd">Ctrl+Shift+G</span>
            <span>AI 助手</span>
            <span className="kbd">Ctrl+Shift+A</span>
            <span>文档内查找</span>
            <span className="kbd">Ctrl+F</span>
            <span>保存当前文档</span>
            <span className="kbd">Ctrl+S</span>
            <span>关闭当前标签页</span>
            <span className="kbd">Ctrl+W</span>
            <span>打开设置</span>
            <span className="kbd">Ctrl+,</span>
          </div>
        </section>
      </div>
    </div>
  );
}
