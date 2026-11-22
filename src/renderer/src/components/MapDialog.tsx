import { useEffect, useState } from 'react';
import { Image, Loader2, Map as MapIcon, Upload } from 'lucide-react';
import type { PickMapImageResult } from '@shared/types';
import { validateEntryName } from '@shared/paths';
import type { MapDialogRequest } from '../state/types';

interface Props {
  request: MapDialogRequest | null;
  onClose: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function MapDialog({ request, onClose }: Props) {
  const [name, setName] = useState('');
  const [image, setImage] = useState<PickMapImageResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!request) {
      return;
    }
    setName('');
    setImage(null);
    setError(null);
    setPicking(false);
    setSubmitting(false);
  }, [request]);

  if (!request) {
    return null;
  }

  const pick = async () => {
    if (picking || submitting) {
      return;
    }
    setPicking(true);
    setError(null);
    try {
      const result = await window.worlder.pickMapImage();
      if (!result) {
        return;
      }
      setImage(result);
      if (!name.trim()) {
        setName(result.name.replace(/\.[^.]+$/, ''));
      }
    } catch (pickError) {
      setError(messageOf(pickError));
    } finally {
      setPicking(false);
    }
  };

  const submit = async () => {
    if (submitting) {
      return;
    }
    const trimmed = name.trim();
    const nameError = validateEntryName(trimmed);
    if (nameError) {
      setError(nameError);
      return;
    }
    if (!image) {
      setError('请先选择底图');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await request.submit({ name: trimmed, imagePath: image.path });
      onClose();
    } catch (submitError) {
      setError(messageOf(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div
        className="modal map-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-dialog-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !submitting) {
            onClose();
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            void submit();
          }
        }}
      >
        <h2 id="map-dialog-title" className="modal-title">
          新建地图
        </h2>
        <p className="modal-description">
          导入一张底图, Worlder 会为它建立独立的图层和坐标范围.
        </p>

        <label className="field modal-field">
          <span className="field-label">地图名称</span>
          <input
            className="input"
            value={name}
            autoFocus
            placeholder="例如: 承明大陆"
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
        </label>

        <div className="field modal-field">
          <span className="field-label">底图</span>
          <div className={`map-dialog-image${image ? ' has-image' : ''}`}>
            {image ? (
              <>
                <span className="map-dialog-image-icon">
                  <Image size={20} />
                </span>
                <span className="map-dialog-image-text">
                  <span className="map-dialog-image-name" title={image.name}>
                    {image.name}
                  </span>
                  <span className="map-dialog-image-meta">
                    {image.width} x {image.height} · {formatSize(image.size)}
                  </span>
                </span>
                <button
                  type="button"
                  className="button small"
                  onClick={() => void pick()}
                  disabled={picking || submitting}
                >
                  更换
                </button>
              </>
            ) : (
              <button
                type="button"
                className="map-dialog-pick"
                onClick={() => void pick()}
                disabled={picking || submitting}
              >
                {picking ? <Loader2 size={18} className="spin" /> : <Upload size={18} />}
                <span>选择底图</span>
                <small>PNG, JPG, WebP, GIF, 最大 32768 像素</small>
              </button>
            )}
          </div>
        </div>

        {error && <p className="modal-error">{error}</p>}

        <div className="modal-actions">
          <button
            type="button"
            className="button"
            onClick={onClose}
            disabled={submitting}
          >
            取消
          </button>
          <button
            type="button"
            className="button primary"
            onClick={() => void submit()}
            disabled={submitting || picking || !image}
          >
            {submitting ? <Loader2 size={14} className="spin" /> : <MapIcon size={14} />}
            创建地图
          </button>
        </div>
      </div>
    </div>
  );
}