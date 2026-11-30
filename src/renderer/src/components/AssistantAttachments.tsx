import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Image as ImageIcon, X } from 'lucide-react';
import {
  assistantFileNameParts,
  isAssistantImageAttachment
} from '@shared/assistant';
import type { AssistantAttachment } from '@shared/assistant';

interface Props {
  attachments: AssistantAttachment[];
  removable?: boolean;
  onRemove?: (attachment: AssistantAttachment) => void;
  onOpenFile?: (attachment: AssistantAttachment) => void;
  className?: string;
}

function formatAttachmentSize(size?: number): string {
  if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) {
    return '';
  }
  if (size < 1024) {
    return `${Math.round(size)}B`;
  }
  const units = ['K', 'M', 'G', 'T'];
  let value = size / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = value >= 10 ? 0 : 1;
  return `${value.toFixed(digits).replace(/\.0$/, '')}${units[unit]}`;
}

function AttachmentName({ name }: { name: string }) {
  const parts = assistantFileNameParts(name);
  return (
    <span className="assistant-attachment-name" title={name}>
      <span className="assistant-attachment-name-base">{parts.base}</span>
      {parts.extension && (
        <span className="assistant-attachment-name-ext">{parts.extension}</span>
      )}
    </span>
  );
}

export function AssistantAttachmentList({
  attachments,
  removable = false,
  onRemove,
  onOpenFile,
  className
}: Props) {
  const [preview, setPreview] = useState<AssistantAttachment | null>(null);

  useEffect(() => {
    if (!preview) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreview(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [preview]);

  if (attachments.length === 0) {
    return null;
  }

  const images = attachments.filter((attachment) =>
    isAssistantImageAttachment(attachment)
  );
  const files = attachments.filter(
    (attachment) => !isAssistantImageAttachment(attachment)
  );

  const renderImage = (attachment: AssistantAttachment) => (
    <div
      key={`${attachment.uri}:${attachment.path ?? ''}:${attachment.name}`}
      role="button"
      tabIndex={0}
      className="assistant-attachment-item image"
      title={attachment.name}
      onClick={() => setPreview(attachment)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) {
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          setPreview(attachment);
        }
      }}
    >
      {attachment.preview ? (
        <img
          src={attachment.preview}
          alt={attachment.name}
          draggable={false}
        />
      ) : (
        <span className="assistant-attachment-image-placeholder">
          <ImageIcon size={20} />
        </span>
      )}
      <span className="assistant-attachment-image-name">
        <AttachmentName name={attachment.name} />
      </span>
      {removable && onRemove && (
        <button
          type="button"
          className="assistant-attachment-image-remove"
          title="移除图片"
          aria-label="移除图片"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onRemove(attachment);
          }}
        />
      )}
    </div>
  );

  const renderFile = (attachment: AssistantAttachment) => {
    const size = formatAttachmentSize(attachment.size);
    return (
      <div
        key={`${attachment.uri}:${attachment.path ?? ''}:${attachment.name}`}
        role="button"
        tabIndex={0}
        className="assistant-file-row"
        title={attachment.name}
        onClick={() => onOpenFile?.(attachment)}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) {
            return;
          }
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onOpenFile?.(attachment);
          }
        }}
      >
        <FileText size={14} className="assistant-file-icon" />
        <span className="assistant-file-name">
          <AttachmentName name={attachment.name} />
        </span>
        {size && (
          <span className="assistant-file-size" title={`${attachment.size} 字节`}>
            {size}
          </span>
        )}
        {removable && onRemove && (
          <button
            type="button"
            className="assistant-file-remove"
            title="移除文件"
            aria-label="移除文件"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onRemove(attachment);
            }}
          />
        )}
      </div>
    );
  };

  return (
    <>
      <div
        className={`assistant-attachment-list${className ? ` ${className}` : ''}`}
      >
        {images.length > 0 && (
          <div className="assistant-attachment-row images">
            {images.map(renderImage)}
          </div>
        )}
        {files.length > 0 && (
          <div className="assistant-attachment-row files">
            {files.map(renderFile)}
          </div>
        )}
      </div>

      {preview &&
        createPortal(
          <div
            className="assistant-image-preview"
            role="dialog"
            aria-label={preview.name}
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) {
                setPreview(null);
              }
            }}
          >
            <div className="assistant-image-preview-card">
              {preview.preview ? (
                <img src={preview.preview} alt={preview.name} />
              ) : (
                <div className="assistant-image-preview-empty">
                  <ImageIcon size={28} />
                  <span>无法预览这张图片</span>
                </div>
              )}
              <div className="assistant-image-preview-bar">
                <AttachmentName name={preview.name} />
                <button
                  type="button"
                  className="assistant-image-preview-close"
                  title="关闭预览"
                  onClick={() => setPreview(null)}
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}