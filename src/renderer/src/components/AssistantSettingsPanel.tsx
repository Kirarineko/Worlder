import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2
} from 'lucide-react';
import {
  ASSISTANT_DEFAULT_EFFORTS,
  ASSISTANT_PROVIDER_PRESETS,
  ASSISTANT_PROVIDER_PROTOCOLS,
  assistantModelKey,
  assistantProtocolLabel,
  assistantDefaultProviderId,
  assistantProviderPreset,
  defaultAssistantProtocol,
  enabledAssistantModelIds,
  isAssistantProviderIdReserved,
  isAssistantProviderIdValid,
  normalizeAssistantModelContextLimit,
  normalizeAssistantModelEfforts,
  normalizeAssistantProviderId,
  sameAssistantModel,
  uniqueAssistantProviderId
} from '@shared/assistant';
import type {
  AssistantModelEntry,
  AssistantModelFetchInput,
  AssistantModelRef,
  AssistantProviderInput,
  AssistantProviderKind,
  AssistantProviderProtocol,
  AssistantProviderView,
  AssistantRemoteModel
} from '@shared/assistant';
import { useAssistant } from '../state/useAssistant';

const ALL_PRESETS = Object.keys(ASSISTANT_PROVIDER_PRESETS) as AssistantProviderKind[];

interface ProviderDraft {
  id: string;
  kind: AssistantProviderKind;
  protocol: AssistantProviderProtocol;
  name: string;
  baseUrl: string;
  models: AssistantModelEntry[];
  apiKey: string;
  keyTouched: boolean;
  showKey: boolean;
}

function draftFromProvider(provider: AssistantProviderView): ProviderDraft {
  return {
    id: provider.id,
    kind: provider.kind,
    protocol: provider.protocol,
    name: provider.name,
    baseUrl: provider.baseUrl,
    models: provider.models.map((model) => ({ ...model })),
    apiKey: '',
    keyTouched: false,
    showKey: false
  };
}

function newDraft(
  kind: AssistantProviderKind,
  protocol: AssistantProviderProtocol,
  usedIds: string[]
): ProviderDraft {
  const preset = assistantProviderPreset(kind);
  const manual = kind === 'manual';
  return {
    id: uniqueAssistantProviderId(
      manual ? 'provider' : assistantDefaultProviderId(kind),
      usedIds
    ),
    kind,
    protocol,
    name: manual ? '自定义提供商' : preset.label,
    baseUrl: preset.baseUrl,
    models: [],
    apiKey: '',
    keyTouched: false,
    showKey: false
  };
}

function providerInputFromDraft(
  draft: ProviderDraft,
  previousId?: string
): AssistantProviderInput {
  return {
    id: normalizeAssistantProviderId(draft.id),
    previousId,
    kind: draft.kind,
    protocol: draft.protocol,
    name:
      draft.name.trim() ||
      (draft.kind === 'manual'
        ? '自定义提供商'
        : assistantProviderPreset(draft.kind).label),
    baseUrl: draft.baseUrl.trim(),
    models: draft.models
      .map((model) => {
        const contextLimit = normalizeAssistantModelContextLimit(model.contextLimit);
        return {
          id: model.id.trim(),
          enabled: model.enabled,
          efforts: normalizeAssistantModelEfforts(model.efforts),
          ...(contextLimit !== null ? { contextLimit } : {})
        };
      })
      .filter((model) => model.id),
    ...(draft.keyTouched ? { apiKey: draft.apiKey.trim() || null } : {})
  };
}

function providerMeta(provider: AssistantProviderView): string {
  const enabled = enabledAssistantModelIds(provider.models).length;
  const total = provider.models.length;
  const models =
    total === 0 ? '还没有模型' : `${enabled}/${total} 个模型启用`;
  return `ID ${provider.id} · ${assistantProtocolLabel(provider.protocol)} · ${models}`;
}

function ProtocolPills({
  value,
  onChange,
  disabled
}: {
  value: AssistantProviderProtocol;
  onChange: (protocol: AssistantProviderProtocol) => void;
  disabled: boolean;
}) {
  return (
    <div className="assistant-protocol-pills" role="radiogroup" aria-label="协议">
      {ASSISTANT_PROVIDER_PROTOCOLS.map((protocol) => (
        <button
          key={protocol.id}
          type="button"
          role="radio"
          aria-checked={value === protocol.id}
          title={protocol.description}
          disabled={disabled}
          className={`assistant-protocol-pill${
            value === protocol.id ? ' active' : ''
          }`}
          onClick={() => onChange(protocol.id)}
        >
          {protocol.label}
        </button>
      ))}
    </div>
  );
}

function ProviderPresetPicker({
  value,
  onChange,
  disabled
}: {
  value: AssistantProviderKind | null;
  onChange: (kind: AssistantProviderKind) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    inputRef.current?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const normalized = query.trim().toLowerCase();
  const filtered = ALL_PRESETS.filter((kind) => {
    if (!normalized) {
      return true;
    }
    const preset = assistantProviderPreset(kind);
    return (
      preset.label.toLowerCase().includes(normalized) ||
      preset.description.toLowerCase().includes(normalized) ||
      kind.includes(normalized)
    );
  });
  const selected = value ? assistantProviderPreset(value) : null;

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="assistant-provider-picker" ref={containerRef}>
      {open ? (
        <div className="assistant-provider-picker-input">
          <Search size={12} />
          <input
            ref={inputRef}
            value={query}
            placeholder="搜索预设提供商"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                close();
              }
            }}
          />
          <ChevronDown size={12} />
        </div>
      ) : (
        <button
          type="button"
          className="assistant-provider-picker-trigger"
          disabled={disabled}
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <span>{selected?.label ?? '选择预设提供商'}</span>
          <ChevronDown size={12} />
        </button>
      )}
      {open && (
        <div className="assistant-provider-picker-menu" role="listbox">
          {filtered.length === 0 && (
            <div className="assistant-provider-picker-empty">没有匹配的提供商</div>
          )}
          {filtered.map((kind) => {
            const preset = assistantProviderPreset(kind);
            return (
              <button
                key={kind}
                type="button"
                role="option"
                aria-selected={value === kind}
                className={`assistant-provider-picker-option${
                  value === kind ? ' active' : ''
                }`}
                onClick={() => {
                  onChange(kind);
                  close();
                }}
              >
                <span>{preset.label}</span>
                <span>{preset.description}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const DEFAULT_EFFORT_VALUES = ASSISTANT_DEFAULT_EFFORTS as readonly string[];

function ModelEffortsPanel({
  efforts,
  contextLimit,
  onChange,
  onContextLimitChange
}: {
  efforts: string[];
  contextLimit: number | null;
  onChange: (efforts: string[]) => void;
  onContextLimitChange: (contextLimit: number | null) => void;
}) {
  const [custom, setCustom] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const customEfforts = efforts.filter((effort) => !DEFAULT_EFFORT_VALUES.includes(effort));
  const options = [...DEFAULT_EFFORT_VALUES, ...customEfforts];
  const addCustom = () => {
    const value = custom.trim().slice(0, 40);
    if (!value) {
      return;
    }
    if (value.includes('#') || value === 'default') {
      setCustomError(value === 'default' ? 'default 是保留值' : '不能包含 #');
      return;
    }
    onChange(normalizeAssistantModelEfforts([...efforts, value]));
    setCustom('');
    setCustomError(null);
  };
  return (
    <div className="assistant-model-efforts">
      <div className="assistant-model-context-limit">
        <div className="assistant-model-efforts-head">
          <span>上下文上限</span>
          <span>留空时使用提供商元数据, 未知模型默认 200k</span>
        </div>
        <div className="assistant-model-context-input">
          <input
            className="input"
            type="number"
            min={1}
            step={1000}
            value={contextLimit ?? ''}
            placeholder="自动"
            onChange={(event) =>
              onContextLimitChange(
                normalizeAssistantModelContextLimit(event.target.value)
              )
            }
          />
          <span>tokens</span>
        </div>
      </div>
      <div className="assistant-model-options-divider" />
      <div className="assistant-model-efforts-head">
        <span>允许的思考强度</span>
        <span>选中的值会原样写入请求</span>
      </div>
      <div className="assistant-model-effort-grid">
        {options.map((effort) => (
          <label key={effort} className="assistant-model-effort-option">
            <input
              type="checkbox"
              checked={efforts.includes(effort)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? normalizeAssistantModelEfforts([...efforts, effort])
                    : efforts.filter((item) => item !== effort)
                )
              }
            />
            <span>{effort}</span>
          </label>
        ))}
      </div>
      <div className="assistant-model-effort-custom">
        <input
          className="input"
          value={custom}
          maxLength={40}
          placeholder="新增自定义文本"
          onChange={(event) => {
            setCustom(event.target.value);
            setCustomError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addCustom();
            }
          }}
        />
        <button type="button" className="button small" onClick={addCustom}>
          <Plus size={11} />
          添加
        </button>
      </div>
      {customError && <span className="assistant-field-hint">{customError}</span>}
    </div>
  );
}

function FetchModelsDialog({
  models,
  fetched,
  providerName,
  onAdd,
  onClose
}: {
  models: AssistantModelEntry[];
  fetched: AssistantRemoteModel[];
  providerName: string;
  onAdd: (models: AssistantRemoteModel[]) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const existing = new Set(models.map((model) => model.id.trim()));
  const normalized = query.trim().toLowerCase();
  const filtered = fetched.filter(
    (model) =>
      !normalized ||
      model.id.toLowerCase().includes(normalized) ||
      model.name.toLowerCase().includes(normalized)
  );
  const addable = filtered.filter((model) => !existing.has(model.id));
  const allSelected = addable.length > 0 && addable.every((model) => selected.includes(model.id));
  const toggle = (id: string) => {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  };
  return (
    <div
      className="modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="modal assistant-model-fetch-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="assistant-model-fetch-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onClose();
          }
        }}
      >
        <h2 id="assistant-model-fetch-title" className="modal-title">
          选择要添加的模型
        </h2>
        <p className="modal-description">
          {providerName} 返回 {fetched.length} 个模型, 已存在的不会重复添加.
        </p>
        <div className="assistant-model-fetch-search">
          <Search size={13} />
          <input
            autoFocus
            value={query}
            placeholder="搜索模型 ID 或名称"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="assistant-model-fetch-tools">
          <button
            type="button"
            className="text-button"
            disabled={addable.length === 0}
            onClick={() =>
              setSelected(
                allSelected ? [] : addable.map((model) => model.id)
              )
            }
          >
            {allSelected ? '取消全选' : '全选可添加项'}
          </button>
          <span>{selected.length} 项已选</span>
        </div>
        <div className="assistant-model-fetch-list">
          {filtered.length === 0 && (
            <div className="assistant-model-fetch-empty">没有匹配的模型</div>
          )}
          {filtered.map((model) => {
            const exists = existing.has(model.id);
            return (
              <label
                key={model.id}
                className={`assistant-model-fetch-row${exists ? ' exists' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={exists || selected.includes(model.id)}
                  disabled={exists}
                  onChange={() => toggle(model.id)}
                />
                <span className="assistant-model-fetch-main">
                  <span className="assistant-model-fetch-name">{model.name}</span>
                  {model.name !== model.id && (
                    <span className="assistant-model-fetch-id">{model.id}</span>
                  )}
                  {model.efforts.length > 0 && (
                    <span className="assistant-model-fetch-efforts">
                      {model.efforts.join(' / ')}
                    </span>
                  )}
                </span>
                {exists && <span className="assistant-model-fetch-exists">已存在</span>}
              </label>
            );
          })}
        </div>
        <div className="modal-actions">
          <button type="button" className="button" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="button primary"
            disabled={selected.length === 0}
            onClick={() =>
              onAdd(fetched.filter((model) => selected.includes(model.id)))
            }
          >
            添加 {selected.length} 个模型
          </button>
        </div>
      </div>
    </div>
  );
}

function ModelListEditor({
  models,
  onChange,
  protocol,
  baseUrl,
  apiKey,
  storedProviderId,
  providerName,
  needsKey,
  hasStoredKey
}: {
  models: AssistantModelEntry[];
  onChange: (models: AssistantModelEntry[]) => void;
  protocol: AssistantProviderProtocol;
  baseUrl: string;
  apiKey: string;
  storedProviderId?: string;
  providerName: string;
  needsKey: boolean;
  hasStoredKey: boolean;
}) {
  const [openOptions, setOpenOptions] = useState<number | null>(null);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetched, setFetched] = useState<AssistantRemoteModel[] | null>(null);

  const fetchModels = async () => {
    setFetchError(null);
    if (!baseUrl.trim()) {
      setFetchError('请先填写 Base URL');
      return;
    }
    if (needsKey && !apiKey.trim() && !hasStoredKey) {
      setFetchError('请先填写 API Key');
      return;
    }
    setFetching(true);
    try {
      const input: AssistantModelFetchInput = {
        protocol,
        baseUrl: baseUrl.trim(),
        ...(storedProviderId ? { providerId: storedProviderId } : {}),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {})
      };
      setFetched(await window.worlder.assistantFetchModels(input));
    } catch (error) {
      setFetchError(error instanceof Error ? error.message : String(error));
    } finally {
      setFetching(false);
    }
  };

  const addFetched = (picked: AssistantRemoteModel[]) => {
    const seen = new Set(models.map((model) => model.id.trim()));
    const next = [...models];
    for (const model of picked) {
      if (seen.has(model.id)) {
        continue;
      }
      seen.add(model.id);
      next.push({ id: model.id, enabled: true, efforts: model.efforts });
    }
    onChange(next);
    setFetched(null);
  };

  return (
    <div className="assistant-model-editor">
      <div className="assistant-model-editor-head">
        <span>启用</span>
        <span>模型 ID</span>
        <span>设置</span>
        <span />
      </div>
      {models.length === 0 && (
        <div className="assistant-model-empty">
          还没有模型条目, 新建模型后填写模型 ID.
        </div>
      )}
      {models.map((model, index) => (
        <div className="assistant-model-entry" key={index}>
          <div className="assistant-model-row">
            <input
              type="checkbox"
              checked={model.enabled}
              aria-label={`启用模型 ${model.id || index + 1}`}
              onChange={(event) =>
                onChange(
                  models.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, enabled: event.target.checked }
                      : item
                  )
                )
              }
            />
            <input
              className="input"
              value={model.id}
              placeholder="输入模型 ID"
              onChange={(event) =>
                onChange(
                  models.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, id: event.target.value }
                      : item
                  )
                )
              }
            />
            <button
              type="button"
              className={`assistant-model-effort-toggle${
                model.efforts.length > 0 || model.contextLimit
                  ? ' has-efforts'
                  : ''
              }`}
              title="设置上下文上限和思考强度"
              aria-expanded={openOptions === index}
              onClick={() =>
                setOpenOptions((current) => (current === index ? null : index))
              }
            >
              {openOptions === index ? (
                <ChevronDown size={12} />
              ) : (
                <ChevronRight size={12} />
              )}
            </button>
            <button
              type="button"
              className="icon-button"
              title="删除模型"
              onClick={() =>
                onChange(models.filter((_item, itemIndex) => itemIndex !== index))
              }
            >
              <Trash2 size={13} />
            </button>
          </div>
          {openOptions === index && (
            <ModelEffortsPanel
              efforts={model.efforts}
              contextLimit={model.contextLimit ?? null}
              onChange={(efforts) =>
                onChange(
                  models.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, efforts } : item
                  )
                )
              }
              onContextLimitChange={(contextLimit) =>
                onChange(
                  models.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, contextLimit: contextLimit ?? undefined }
                      : item
                  )
                )
              }
            />
          )}
        </div>
      ))}
      <div className="assistant-model-actions">
        <button
          type="button"
          className="button small"
          disabled={fetching}
          onClick={() => void fetchModels()}
        >
          {fetching ? (
            <Loader2 size={12} className="spin" />
          ) : (
            <RefreshCw size={12} />
          )}
          获取模型列表
        </button>
        <button
          type="button"
          className="button small"
          onClick={() =>
            onChange([...models, { id: '', enabled: true, efforts: [] }])
          }
        >
          <Plus size={12} />
          新建模型
        </button>
      </div>
      {fetchError && (
        <div className="assistant-model-fetch-error">
          <AlertTriangle size={12} />
          <span>{fetchError}</span>
        </div>
      )}
      {fetched && (
        <FetchModelsDialog
          models={models}
          fetched={fetched}
          providerName={providerName}
          onAdd={addFetched}
          onClose={() => setFetched(null)}
        />
      )}
    </div>
  );
}

export function AssistantSettingsPanel() {
  const assistant = useAssistant();
  const {
    settings,
    status,
    models,
    savingSettings,
    error,
    saveSettings,
    setDefaultModel,
    restart,
    dismissError
  } = assistant;
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState<ProviderDraft | null>(null);
  const [addPreset, setAddPreset] = useState<AssistantProviderKind | ''>('');
  const [addProtocol, setAddProtocol] =
    useState<AssistantProviderProtocol>('openai-chat');
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const providers = settings?.providers ?? [];
  const configuredIds = useMemo(
    () => providers.map((provider) => provider.id),
    [providers]
  );
  const draftPreset = draft ? assistantProviderPreset(draft.kind) : null;
  const draftNeedsKey = draftPreset?.needsKey ?? false;
  const editingExisting = editingId !== null && editingId !== 'new';
  const draftHasStoredKey = draft
    ? providers.find(
        (provider) =>
          provider.id === (editingExisting ? editingId : draft.id)
      )?.hasApiKey ?? false
    : false;
  const defaultModelValue = settings?.defaultModel
    ? assistantModelKey(settings.defaultModel)
    : '';
  const defaultModelAvailable =
    settings?.defaultModel &&
    models.some((model) => sameAssistantModel(model, settings.defaultModel));
  const keyStorage = settings?.keyStorage ?? 'plain';

  if (!settings) {
    return (
      <section className="settings-section assistant-settings">
        <div className="settings-section-head">
          <h2>
            <Sparkles size={16} />
            AI 助手
          </h2>
        </div>
        <div className="assistant-settings-loading">
          <Loader2 size={15} className="spin" />
          <span>正在读取助手设置</span>
        </div>
      </section>
    );
  }

  const selectAddPreset = (kind: AssistantProviderKind) => {
    setAddPreset(kind);
    if (kind !== 'manual') {
      setAddProtocol(defaultAssistantProtocol(kind));
    }
  };

  const startAdd = () => {
    const kind = addPreset || 'manual';
    setEditingId('new');
    setDraft(newDraft(kind, addProtocol, configuredIds));
    setFormError(null);
    setRemovingId(null);
  };

  const startEdit = (provider: AssistantProviderView) => {
    setEditingId(provider.id);
    setDraft(draftFromProvider(provider));
    setFormError(null);
    setRemovingId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
    setFormError(null);
  };

  const saveDraft = async () => {
    if (!draft) {
      return;
    }
    const input = providerInputFromDraft(
      draft,
      editingExisting ? editingId : undefined
    );
    if (!input.id || !isAssistantProviderIdValid(input.id)) {
      setFormError('请填写有效的提供商 ID');
      return;
    }
    if (isAssistantProviderIdReserved(input.id)) {
      setFormError('这个 ID 与 OpenCode 内置提供商冲突, 请换一个');
      return;
    }
    if (providers.some((provider) => provider.id === input.id && provider.id !== editingId)) {
      setFormError('提供商 ID 已存在');
      return;
    }
    if (draftNeedsKey && !input.apiKey && !draftHasStoredKey) {
      setFormError('请填写 API Key');
      return;
    }
    if (!input.baseUrl) {
      setFormError('请填写 Base URL');
      return;
    }
    const nextProviders = providers.some((provider) => provider.id === editingId)
      ? providers.map((provider) =>
          provider.id === editingId ? input : provider
        )
      : [...providers, input];
    let nextDefaultModel = settings.defaultModel;
    if (
      editingExisting &&
      editingId &&
      editingId !== input.id &&
      nextDefaultModel?.providerID === editingId
    ) {
      nextDefaultModel = { ...nextDefaultModel, providerID: input.id };
    }
    setFormError(null);
    try {
      await saveSettings({
        providers: nextProviders,
        defaultModel: nextDefaultModel
      });
      setEditingId(null);
      setDraft(null);
    } catch (nextError) {
      setFormError(nextError instanceof Error ? nextError.message : String(nextError));
    }
  };

  const removeProvider = async (id: string) => {
    const nextProviders = providers.filter((provider) => provider.id !== id);
    setFormError(null);
    try {
      await saveSettings({
        providers: nextProviders,
        defaultModel: settings.defaultModel
      });
      setRemovingId(null);
      if (editingId === id) {
        cancelEdit();
      }
    } catch (nextError) {
      setFormError(nextError instanceof Error ? nextError.message : String(nextError));
    }
  };

  const chooseDefaultModel = (value: string) => {
    if (!value) {
      void setDefaultModel(null);
      return;
    }
    const model = models.find((item) => assistantModelKey(item) === value);
    if (model) {
      const ref: AssistantModelRef = {
        providerID: model.providerID,
        modelID: model.modelID
      };
      void setDefaultModel(ref);
    }
  };

  return (
    <section className="settings-section assistant-settings">
      <div className="settings-section-head">
        <h2>
          <Sparkles size={16} />
          AI 助手
        </h2>
        <div className="assistant-settings-status">
          <span className={`assistant-runtime-dot ${status.state}`} />
          <span>
            {status.state === 'ready'
              ? '运行时已连接'
              : status.state === 'starting'
                ? '正在启动'
                : status.state === 'error'
                  ? '运行异常'
                  : '未启动'}
          </span>
          <button type="button" className="text-button" onClick={() => void restart()}>
            <RefreshCw size={12} />
            重启
          </button>
        </div>
      </div>

      <div className="assistant-settings-note">
        <KeyRound size={14} />
        <span>
          {keyStorage === 'os'
            ? 'API Key 由主进程使用系统安全存储保存, 保存后不会回传给渲染进程。'
            : '当前系统没有可用的安全存储, API Key 会以明文保存在本机设置文件中。'}
        </span>
      </div>

      {status.state === 'error' && status.error && (
        <div className="assistant-settings-alert">
          <AlertTriangle size={14} />
          <span>{status.error}</span>
        </div>
      )}

      {(error || formError) && (
        <div className="assistant-settings-alert">
          <AlertTriangle size={14} />
          <span>{formError ?? error}</span>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setFormError(null);
              dismissError();
            }}
          >
            关闭
          </button>
        </div>
      )}

      <div className="field-row assistant-default-model">
        <div className="field-label-block">
          <span className="field-label">默认模型</span>
          <span className="field-hint">新会话和右侧栏会优先使用这个模型</span>
        </div>
        <div className="field-control">
          <select
            className="input assistant-settings-select"
            value={defaultModelAvailable ? defaultModelValue : ''}
            disabled={models.length === 0 || savingSettings}
            onChange={(event) => chooseDefaultModel(event.target.value)}
          >
            <option value="">
              {models.length === 0 ? '启用模型后可用' : '跟随第一个可用模型'}
            </option>
            {models.map((model) => (
              <option key={assistantModelKey(model)} value={assistantModelKey(model)}>
                {model.providerName} / {model.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="assistant-provider-list">
        {providers.length === 0 && (
          <div className="assistant-provider-empty">
            <KeyRound size={18} />
            <div>
              <strong>还没有配置提供商</strong>
              <span>添加一个提供商后, 右侧助手栏才能选择和调用模型。</span>
            </div>
          </div>
        )}
        {providers.map((provider) => {
          const preset = assistantProviderPreset(provider.kind);
          const editing = editingId === provider.id && draft;
          return (
            <div key={provider.id} className="assistant-provider-card">
              <div className="assistant-provider-row">
                <div className="assistant-provider-main">
                  <span className="assistant-provider-name">{provider.name}</span>
                  <span className="assistant-provider-meta">
                    {providerMeta(provider)}
                  </span>
                </div>
                <span
                  className={`assistant-provider-badge ${
                    preset.needsKey
                      ? provider.hasApiKey
                        ? 'ready'
                        : 'missing'
                      : 'local'
                  }`}
                >
                  {preset.needsKey
                    ? provider.hasApiKey
                      ? 'Key 已保存'
                      : '缺少 Key'
                    : '无需 Key'}
                </span>
                <button
                  type="button"
                  className="button small"
                  onClick={() => (editing ? cancelEdit() : startEdit(provider))}
                >
                  <Pencil size={12} />
                  {editing ? '收起' : '编辑'}
                </button>
                {removingId === provider.id ? (
                  <button
                    type="button"
                    className="button small danger"
                    disabled={savingSettings}
                    onClick={() => void removeProvider(provider.id)}
                  >
                    确认删除
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button small"
                    title="删除提供商"
                    onClick={() => setRemovingId(provider.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>

              {editing && draft && (
                <div className="assistant-provider-editor">
                  <div className="assistant-provider-editor-grid">
                    <label className="assistant-field">
                      <span>提供商 ID</span>
                      <input
                        className="input"
                        value={draft.id}
                        disabled={savingSettings}
                        onChange={(event) =>
                          setDraft({ ...draft, id: event.target.value })
                        }
                      />
                      <span className="assistant-field-hint">
                        {editingExisting
                          ? 'ID 可直接修改, 旧会话中的模型引用可能需要重新选择'
                          : '唯一 ID, 不要使用内置提供商名称'}
                      </span>
                    </label>
                    <label className="assistant-field">
                      <span>显示名称</span>
                      <input
                        className="input"
                        value={draft.name}
                        maxLength={80}
                        onChange={(event) =>
                          setDraft({ ...draft, name: event.target.value })
                        }
                      />
                    </label>
                    <div className="assistant-field assistant-field-wide">
                      <span>协议</span>
                      <ProtocolPills
                        value={draft.protocol}
                        onChange={(protocol) => setDraft({ ...draft, protocol })}
                        disabled={savingSettings}
                      />
                    </div>
                    <label className="assistant-field">
                      <span>Base URL</span>
                      <input
                        className="input"
                        value={draft.baseUrl}
                        placeholder={
                          assistantProviderPreset(draft.kind).baseUrl ||
                          'https://example.com/v1'
                        }
                        onChange={(event) =>
                          setDraft({ ...draft, baseUrl: event.target.value })
                        }
                      />
                    </label>
                    <label className="assistant-field">
                      <span>{draftNeedsKey ? 'API Key' : 'API Key (可选)'}</span>
                      <div className="assistant-key-field">
                        <input
                          className="input"
                          type={draft.showKey ? 'text' : 'password'}
                          value={draft.apiKey}
                          placeholder={
                            draftHasStoredKey
                              ? '已保存, 留空保持不变'
                              : draftNeedsKey
                                ? '输入 API Key'
                                : '本地服务通常不需要'
                          }
                          onChange={(event) =>
                            setDraft({
                              ...draft,
                              apiKey: event.target.value,
                              keyTouched: true
                            })
                          }
                        />
                        <button
                          type="button"
                          className="icon-button"
                          title={draft.showKey ? '隐藏 Key' : '显示 Key'}
                          onClick={() =>
                            setDraft({ ...draft, showKey: !draft.showKey })
                          }
                        >
                          {draft.showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </label>
                    <div className="assistant-field assistant-field-wide">
                      <span>模型列表</span>
                      <ModelListEditor
                        models={draft.models}
                        onChange={(nextModels) =>
                          setDraft({ ...draft, models: nextModels })
                        }
                        protocol={draft.protocol}
                        baseUrl={draft.baseUrl}
                        apiKey={draft.apiKey}
                        storedProviderId={
                          editingExisting ? editingId : undefined
                        }
                        providerName={
                          draft.name.trim() ||
                          assistantProviderPreset(draft.kind).label
                        }
                        needsKey={draftNeedsKey}
                        hasStoredKey={draftHasStoredKey}
                      />
                    </div>
                  </div>
                  <div className="assistant-provider-editor-actions">
                    {draftHasStoredKey && (
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            apiKey: '',
                            keyTouched: true
                          })
                        }
                      >
                        清除已保存的 Key
                      </button>
                    )}
                    <span className="assistant-provider-editor-spacer" />
                    <button type="button" className="button small" onClick={cancelEdit}>
                      取消
                    </button>
                    <button
                      type="button"
                      className="button small primary"
                      disabled={savingSettings}
                      onClick={() => void saveDraft()}
                    >
                      {savingSettings ? (
                        <Loader2 size={12} className="spin" />
                      ) : (
                        <Check size={12} />
                      )}
                      保存
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {editingId === 'new' && draft ? (
        <div className="assistant-provider-card assistant-provider-new">
          <div className="assistant-provider-row">
            <div className="assistant-provider-main">
              <span className="assistant-provider-name">
                {assistantProviderPreset(draft.kind).label}
              </span>
              <span className="assistant-provider-meta">
                {assistantProtocolLabel(draft.protocol)} ·{' '}
                {assistantProviderPreset(draft.kind).description}
              </span>
            </div>
            <button type="button" className="button small" onClick={cancelEdit}>
              取消
            </button>
          </div>
          <div className="assistant-provider-editor">
            <div className="assistant-provider-editor-grid">
              <label className="assistant-field">
                <span>提供商 ID</span>
                <input
                  className="input"
                  value={draft.id}
                  onChange={(event) =>
                    setDraft({ ...draft, id: event.target.value })
                  }
                />
                <span className="assistant-field-hint">
                  唯一 ID, 不要使用内置提供商名称
                </span>
              </label>
              <label className="assistant-field">
                <span>显示名称</span>
                <input
                  className="input"
                  value={draft.name}
                  maxLength={80}
                  onChange={(event) =>
                    setDraft({ ...draft, name: event.target.value })
                  }
                />
              </label>
              <div className="assistant-field assistant-field-wide">
                <span>协议</span>
                <ProtocolPills
                  value={draft.protocol}
                  onChange={(protocol) => setDraft({ ...draft, protocol })}
                  disabled={savingSettings}
                />
              </div>
              <label className="assistant-field">
                <span>Base URL</span>
                <input
                  className="input"
                  value={draft.baseUrl}
                  placeholder={
                    assistantProviderPreset(draft.kind).baseUrl ||
                    'https://example.com/v1'
                  }
                  onChange={(event) =>
                    setDraft({ ...draft, baseUrl: event.target.value })
                  }
                />
              </label>
              <label className="assistant-field">
                <span>{draftNeedsKey ? 'API Key' : 'API Key (可选)'}</span>
                <div className="assistant-key-field">
                  <input
                    className="input"
                    type={draft.showKey ? 'text' : 'password'}
                    value={draft.apiKey}
                    placeholder={
                      draftNeedsKey ? '输入 API Key' : '本地服务通常不需要'
                    }
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        apiKey: event.target.value,
                        keyTouched: true
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-button"
                    title={draft.showKey ? '隐藏 Key' : '显示 Key'}
                    onClick={() => setDraft({ ...draft, showKey: !draft.showKey })}
                  >
                    {draft.showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </label>
              <div className="assistant-field assistant-field-wide">
                <span>模型列表</span>
                <ModelListEditor
                  models={draft.models}
                  onChange={(nextModels) =>
                    setDraft({ ...draft, models: nextModels })
                  }
                  protocol={draft.protocol}
                  baseUrl={draft.baseUrl}
                  apiKey={draft.apiKey}
                  providerName={
                    draft.name.trim() || assistantProviderPreset(draft.kind).label
                  }
                  needsKey={draftNeedsKey}
                  hasStoredKey={false}
                />
              </div>
            </div>
            <div className="assistant-provider-editor-actions">
              <span className="assistant-provider-editor-spacer" />
              <button type="button" className="button small" onClick={cancelEdit}>
                取消
              </button>
              <button
                type="button"
                className="button small primary"
                disabled={savingSettings}
                onClick={() => void saveDraft()}
              >
                {savingSettings ? (
                  <Loader2 size={12} className="spin" />
                ) : (
                  <Plus size={12} />
                )}
                添加
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="assistant-add-provider">
          <ProtocolPills
            value={addProtocol}
            onChange={setAddProtocol}
            disabled={savingSettings}
          />
          <div className="assistant-add-provider-controls">
            <ProviderPresetPicker
              value={addPreset || null}
              onChange={selectAddPreset}
              disabled={savingSettings}
            />
            <button
              type="button"
              className="button assistant-add-provider-button"
              disabled={savingSettings}
              title="添加提供商"
              aria-label="添加提供商"
              onClick={startAdd}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      )}

      <p className="assistant-settings-footnote">
        当前版本已实现对话, 工具调用, 模型切换, 会话管理, 附件, Skills, 模式切换, AGENTS.md 注入,
        权限确认和完全访问模式. 自定义系统提示词, 权限规则编辑, 地图编辑提案和文件级回滚会在后续版本接入.
      </p>
    </section>
  );
}