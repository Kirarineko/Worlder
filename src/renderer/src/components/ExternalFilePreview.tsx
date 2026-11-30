import { AlertCircle, FileQuestion, Image as ImageIcon, Lock } from 'lucide-react';
import type { ExternalTab } from '../state/types';
import { CodeEditor } from './CodeEditor';

interface Props {
  tab: ExternalTab;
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

export function ExternalFilePreview({
  tab,
  editorFontSize,
  editorLineHeight
}: Props) {
  const isMarkdown = /\.(md|markdown|mdx)$/i.test(tab.path);
  const pathParts = tab.path.replace(/\\/g, '/').split('/');
  return (
    <div className="document-editor external-preview">
      <div className="editor-toolbar">
        <div className="breadcrumbs editor-crumbs" title={tab.path}>
          {pathParts.slice(-2, -1).map((part, index) => (
            <span key={`${part}-${index}`} className="crumb">
              {part}
              <span className="external-preview-separator">/</span>
            </span>
          ))}
          <span className="crumb current">{tab.title}</span>
        </div>
        <div className="editor-tools">
          <span className="external-preview-badge">
            <Lock size={11} />
            只读预览
          </span>
        </div>
      </div>
      <div className="editor-body">
        {tab.loading ? (
          <div className="editor-loading">
            <span className="spinner" />
            <span>正在读取文件</span>
          </div>
        ) : tab.error ? (
          <div className="workspace-empty">
            <AlertCircle size={26} />
            <h2>无法预览这个文件</h2>
            <p>{tab.error}</p>
          </div>
        ) : tab.fileKind === 'image' && tab.preview ? (
          <div className="image-view">
            <div className="image-frame">
              <img src={tab.preview} alt={tab.title} />
            </div>
            <div className="image-meta">
              <ImageIcon size={13} />
              <span>{formatBytes(tab.size)}</span>
            </div>
          </div>
        ) : tab.fileKind === 'text' ? (
          <CodeEditor
            key={tab.id}
            value={tab.content}
            language={isMarkdown ? 'markdown' : 'plain'}
            onChange={() => undefined}
            fontSize={editorFontSize}
            lineHeight={editorLineHeight}
            readOnly
          />
        ) : (
          <div className="binary-view">
            <FileQuestion size={32} />
            <h2>
              {tab.fileKind === 'too-large' ? '文件过大' : '无法预览这个文件'}
            </h2>
            <p>{formatBytes(tab.size)}</p>
          </div>
        )}
      </div>
    </div>
  );
}