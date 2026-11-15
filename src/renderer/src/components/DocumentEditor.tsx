import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  ExternalLink,
  FileQuestion,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  SlidersHorizontal
} from 'lucide-react';
import { assetUrl } from '@shared/api';
import { parseFrontmatter } from '@shared/frontmatter';
import { registerFlushHandler } from '../state/saveRegistry';
import type { FileTab } from '../state/types';
import { CodeEditor } from './CodeEditor';
import { FrontmatterPanel } from './FrontmatterPanel';
import { MarkdownPreview } from './MarkdownPreview';

interface Props {
  tab: FileTab;
  onChange: (content: string) => void;
  onSave: (path: string, content: string) => Promise<boolean>;
  onMode: (mode: FileTab['mode']) => void;
  onSetProperties: (show: boolean) => void;
  onSetYamlSource: (show: boolean) => void;
  onCursor: (line: number | null, column: number | null) => void;
  onReveal: (path: string) => void;
  onOpenExternal: (path: string) => void;
  onOpenPath: (path: string) => void;
  editorFontSize: number;
  editorLineHeight: number;
}

function formatBytes(size: number): string {
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function DocumentEditor({
  tab,
  onChange,
  onSave,
  onMode,
  onSetProperties,
  onSetYamlSource,
  onCursor,
  onReveal,
  onOpenExternal,
  onOpenPath,
  editorFontSize,
  editorLineHeight
}: Props) {
  const pendingRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const pathRef = useRef(tab.path);
  const saveRef = useRef(onSave);
  const mountedRef = useRef(true);
  const [saving, setSaving] = useState(false);
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);

  pathRef.current = tab.path;
  saveRef.current = onSave;

  const flush = useCallback(async (): Promise<boolean> => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const content = pendingRef.current;
    if (content === null) {
      return true;
    }
    pendingRef.current = null;
    if (mountedRef.current) {
      setSaving(true);
    }
    const ok = await saveRef.current(pathRef.current, content);
    if (mountedRef.current) {
      setSaving(false);
    }
    if (!ok && pendingRef.current === null) {
      pendingRef.current = content;
    }
    return ok;
  }, []);

  const flushRef = useRef(flush);
  flushRef.current = flush;

  useEffect(() => {
    mountedRef.current = true;
    const unregister = registerFlushHandler(tab.id, () => flushRef.current());
    return () => {
      unregister();
      mountedRef.current = false;
      void flushRef.current();
    };
  }, [tab.id]);

  const scheduleSave = (content: string) => {
    pendingRef.current = content;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      void flushRef.current();
    }, 650);
  };

  const handleChange = (content: string) => {
    onChange(content);
    scheduleSave(content);
  };

  const info = useMemo(() => parseFrontmatter(tab.content), [tab.content]);
  const pathParts = tab.path.split('/');
  const fileName = pathParts[pathParts.length - 1] ?? tab.title;
  const isMarkdown = /\.(md|markdown|mdx)$/i.test(tab.path);
  const isText = tab.fileKind === 'text';
  const saveLabel = saving ? '保存中' : tab.dirty ? '未保存' : '已保存';
  const hasValidFrontmatter = info.exists && !info.error && info.data !== null;
  const lineInFrontmatter = Boolean(
    tab.line && info.lineOffset > 0 && tab.line <= info.lineOffset
  );
  const hideYaml = hasValidFrontmatter && !tab.showYamlSource && !lineInFrontmatter;
  const editorValue = hideYaml ? info.body : tab.content;
  const revealLine =
    hideYaml && tab.line ? Math.max(1, tab.line - info.lineOffset) : tab.line;
  const showPropertyPanel =
    tab.showProperties && info.exists && !lineInFrontmatter && !tab.showYamlSource;

  const handleEditorChange = (next: string) => {
    handleChange(hideYaml ? info.prefix + next : next);
  };

  useEffect(() => {
    if (tab.mode === 'preview') {
      onCursor(null, null);
    }
  }, [onCursor, tab.mode]);

  useEffect(() => {
    setImageSize(null);
  }, [tab.path]);

  return (
    <div className="document-editor">
      <div className="editor-toolbar">
        <div className="breadcrumbs editor-crumbs" title={tab.path}>
          {pathParts.slice(0, -1).map((part, index) => (
            <span key={`${part}-${index}`} className="crumb">
              {part}
              <ChevronRight size={11} />
            </span>
          ))}
          <span className="crumb current">{fileName}</span>
        </div>
        <div className="editor-tools">
          {isText && isMarkdown && !tab.loading && (
            <div className="segmented" role="group" aria-label="编辑模式">
              <button
                type="button"
                className={tab.mode === 'source' ? 'active' : ''}
                onClick={() => {
                  void flushRef.current();
                  onMode('source');
                }}
              >
                原文
              </button>
              <button
                type="button"
                className={tab.mode === 'preview' ? 'active' : ''}
                onClick={() => {
                  void flushRef.current();
                  onMode('preview');
                }}
              >
                预览
              </button>
            </div>
          )}
          {isText && info.exists && (
            <button
              type="button"
              className={`icon-button ${showPropertyPanel ? 'active' : ''}`}
              title={showPropertyPanel ? '隐藏属性面板' : '显示属性并隐藏 YAML'}
              onClick={() => {
                if (showPropertyPanel) {
                  onSetProperties(false);
                } else {
                  onSetYamlSource(false);
                  onSetProperties(true);
                }
              }}
            >
              <SlidersHorizontal size={14} />
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            title="在系统中显示"
            onClick={() => onReveal(tab.path)}
          >
            <FolderOpen size={14} />
          </button>
          {!isText && (
            <button
              type="button"
              className="icon-button"
              title="用系统程序打开"
              onClick={() => onOpenExternal(tab.path)}
            >
              <ExternalLink size={14} />
            </button>
          )}
          {isText && <span className="save-state">{saveLabel}</span>}
        </div>
      </div>

      <div className="editor-body">
        {tab.loading ? (
          <div className="editor-loading">
            <Loader2 size={18} className="spin" />
            <span>正在读取文件</span>
          </div>
        ) : tab.fileKind === 'image' ? (
          <div className="image-view">
            <div className="image-frame">
              <img
                src={`${assetUrl(tab.path)}?v=${Math.round(tab.mtime)}`}
                alt={tab.title}
                onLoad={(event) => {
                  setImageSize({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight
                  });
                }}
              />
            </div>
            <div className="image-meta">
              <ImageIcon size={13} />
              <span>{formatBytes(tab.size)}</span>
              {imageSize && (
                <span>
                  {imageSize.width} x {imageSize.height}
                </span>
              )}
            </div>
          </div>
        ) : tab.fileKind === 'binary' || tab.fileKind === 'too-large' ? (
          <div className="binary-view">
            <FileQuestion size={32} />
            <h2>{tab.fileKind === 'too-large' ? '文件过大' : '无法预览这个文件'}</h2>
            <p>
              {formatBytes(tab.size)} · 用系统程序打开, 或把这个文件交给外部编辑器处理。
            </p>
            <div className="binary-actions">
              <button
                type="button"
                className="button primary"
                onClick={() => onOpenExternal(tab.path)}
              >
                <ExternalLink size={13} />
                用系统程序打开
              </button>
              <button type="button" className="button" onClick={() => onReveal(tab.path)}>
                <FolderOpen size={13} />
                在系统中显示
              </button>
            </div>
          </div>
        ) : (
          <>
            {showPropertyPanel && (
              <FrontmatterPanel
                info={info}
                onHide={() => onSetProperties(false)}
                onEditSource={() => {
                  if (tab.mode !== 'source') {
                    onMode('source');
                  }
                  onSetYamlSource(true);
                  onSetProperties(false);
                }}
              />
            )}
            {tab.mode === 'preview' && isMarkdown ? (
              <div className="preview-scroll">
                <MarkdownPreview
                  content={tab.content}
                  docPath={tab.path}
                  onOpenPath={onOpenPath}
                />
              </div>
            ) : (
              <CodeEditor
                key={`${tab.id}:${hideYaml ? 'body' : 'full'}`}
                value={editorValue}
                language={isMarkdown ? 'markdown' : 'plain'}
                placeholderText={isMarkdown ? '开始写这个文档' : '空文件'}
                revealLine={revealLine}
                onChange={handleEditorChange}
                onCursor={(line, column) => onCursor(line, column)}
                onSave={() => void flushRef.current()}
                onBlur={() => void flushRef.current()}
                fontSize={editorFontSize}
                lineHeight={editorLineHeight}
                lineOffset={hideYaml ? info.lineOffset : 0}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}