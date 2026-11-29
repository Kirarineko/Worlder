import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  History,
  KeyRound,
  Loader2,
  Plus,
  RotateCcw,
  Send,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  X
} from 'lucide-react';
import {
  assistantModelKey,
  assistantProviderLabel,
  assistantSessionDate,
  assistantSessionLabel,
  assistantToolInputText,
  assistantToolSummary,
  sameAssistantModel
} from '@shared/assistant';
import type {
  AssistantMessage,
  AssistantModelInfo,
  AssistantPermissionRequest,
  AssistantToolPart
} from '@shared/assistant';
import { useAssistant } from '../state/useAssistant';
import { ChatMarkdown } from './ChatMarkdown';

interface Props {
  width: number;
  onWidthChange: (width: number) => void;
  onWidthCommit: (width: number) => void;
  onClose: () => void;
  onOpenSettings: () => void;
}

function toolStatusLabel(status: AssistantToolPart['status']): string {
  if (status === 'streaming') {
    return '准备参数';
  }
  if (status === 'running') {
    return '运行中';
  }
  if (status === 'error') {
    return '失败';
  }
  return '完成';
}

function ToolCard({ tool }: { tool: AssistantToolPart }) {
  const [expanded, setExpanded] = useState(tool.status === 'error');
  const inputText = assistantToolInputText(tool);
  const summary = assistantToolSummary(tool);
  const hasDetails = Boolean(inputText || tool.output || tool.error);
  const duration =
    tool.startedAt && tool.completedAt
      ? `${Math.max(0, (tool.completedAt - tool.startedAt) / 1000).toFixed(1)}s`
      : '';
  useEffect(() => {
    if (tool.status === 'error') {
      setExpanded(true);
    }
  }, [tool.status]);
  return (
    <div className={`assistant-tool ${tool.status}`}>
      <button
        type="button"
        className="assistant-tool-head"
        onClick={() => hasDetails && setExpanded((value) => !value)}
        aria-expanded={expanded}
      >
        <span className="assistant-tool-chevron">
          {hasDetails ? (
            expanded ? (
              <ChevronDown size={13} />
            ) : (
              <ChevronRight size={13} />
            )
          ) : (
            <span className="assistant-tool-dot" />
          )}
        </span>
        <span className="assistant-tool-icon">
          {tool.status === 'streaming' || tool.status === 'running' ? (
            <Loader2 size={13} className="spin" />
          ) : tool.status === 'error' ? (
            <AlertCircle size={13} />
          ) : (
            <Check size={13} />
          )}
        </span>
        <span className="assistant-tool-name">{tool.name || '工具'}</span>
        {summary && <span className="assistant-tool-summary">{summary}</span>}
        <span className="assistant-tool-status">{toolStatusLabel(tool.status)}</span>
        {duration && <span className="assistant-tool-time">{duration}</span>}
      </button>
      {expanded && (
        <div className="assistant-tool-body">
          {inputText && (
            <div className="assistant-tool-section">
              <span>参数</span>
              <pre>{inputText}</pre>
            </div>
          )}
          {tool.output && (
            <div className="assistant-tool-section">
              <span>结果</span>
              <pre>{tool.output}</pre>
            </div>
          )}
          {tool.error && (
            <div className="assistant-tool-section error">
              <span>错误</span>
              <pre>{tool.error}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CopyMessageButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      className="assistant-message-action"
      title={copied ? '已复制' : '复制消息'}
      onClick={() => {
        if (!text.trim()) {
          return;
        }
        void window.worlder
          .copyText(text)
          .then(() => setCopied(true))
          .catch(() => undefined);
      }}
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
    </button>
  );
}

function MessageRow({
  message,
  disabled,
  busy,
  onRevert
}: {
  message: AssistantMessage;
  disabled: boolean;
  busy: boolean;
  onRevert: (messageID: string) => void;
}) {
  if (message.role === 'user') {
    return (
      <div className="assistant-message assistant-message-user">
        <div className="assistant-user-bubble">
          <div className="assistant-user-text">{message.text}</div>
        </div>
        <div className="assistant-message-actions">
          <CopyMessageButton text={message.text} />
          <button
            type="button"
            className="assistant-message-action"
            title="回滚到这条消息之前"
            disabled={disabled}
            onClick={() => onRevert(message.id)}
          >
            <RotateCcw size={12} />
          </button>
        </div>
      </div>
    );
  }
  if (message.role === 'system') {
    return (
      <div className="assistant-system-error">
        <AlertCircle size={14} />
        <span>{message.text}</span>
      </div>
    );
  }
  return (
    <div className="assistant-message assistant-message-assistant">
      {message.reasoning && (
        <details className="assistant-reasoning">
          <summary>思考过程</summary>
          <div>{message.reasoning}</div>
        </details>
      )}
      {message.tools.length > 0 && (
        <div className="assistant-tools">
          {message.tools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      )}
      {message.text ? (
        <ChatMarkdown text={message.text} />
      ) : message.error ? null : message.tools.length === 0 && busy ? (
        <div className="assistant-thinking">
          <span />
          <span />
          <span />
        </div>
      ) : null}
      {message.error && (
        <div className="assistant-error-inline">
          <AlertCircle size={13} />
          <span>{message.error}</span>
        </div>
      )}
      {message.text.trim() && (
        <div className="assistant-message-actions">
          <CopyMessageButton text={message.text} />
        </div>
      )}
    </div>
  );
}

function PermissionCard({
  request,
  onReply
}: {
  request: AssistantPermissionRequest;
  onReply: (requestID: string, decision: 'once' | 'always' | 'reject') => void;
}) {
  return (
    <div className="assistant-permission">
      <div className="assistant-permission-head">
        <KeyRound size={14} />
        <span>需要确认</span>
        <span className="assistant-permission-action">{request.action}</span>
      </div>
      {request.message && <p>{request.message}</p>}
      {request.resources.length > 0 && (
        <div className="assistant-permission-resources">
          {request.resources.map((resource) => (
            <code key={resource}>{resource}</code>
          ))}
        </div>
      )}
      <div className="assistant-permission-actions">
        <button type="button" className="button primary" onClick={() => onReply(request.id, 'once')}>
          允许一次
        </button>
        <button type="button" className="button" onClick={() => onReply(request.id, 'always')}>
          始终允许
        </button>
        <button
          type="button"
          className="button danger-ghost"
          onClick={() => onReply(request.id, 'reject')}
        >
          拒绝
        </button>
      </div>
    </div>
  );
}

function modelGroups(models: AssistantModelInfo[]): Array<{
  providerID: string;
  providerName: string;
  models: AssistantModelInfo[];
}> {
  const groups = new Map<
    string,
    { providerID: string; providerName: string; models: AssistantModelInfo[] }
  >();
  for (const model of models) {
    const existing = groups.get(model.providerID);
    if (existing) {
      existing.models.push(model);
    } else {
      groups.set(model.providerID, {
        providerID: model.providerID,
        providerName: model.providerName,
        models: [model]
      });
    }
  }
  return [...groups.values()];
}

export function AssistantSidebar({
  width,
  onWidthChange,
  onWidthCommit,
  onClose,
  onOpenSettings
}: Props) {
  const assistant = useAssistant();
  const {
    status,
    models,
    sessions,
    activeSession,
    activeSessionId,
    selectedModel,
    messages,
    permissions,
    busy,
    loadingSession,
    error,
    initialized,
    selectSession,
    newSession,
    deleteSession,
    send,
    stop,
    switchModel,
    revertTo,
    replyPermission,
    dismissError
  } = assistant;
  const [input, setInput] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState<string | null>(null);
  const [pendingRevert, setPendingRevert] = useState<string | null>(null);
  const [resizing, setResizing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const stickRef = useRef(true);
  const widthRef = useRef(width);
  widthRef.current = width;

  useEffect(() => {
    setInput('');
    setHistoryOpen(false);
    setDeleteArmed(null);
    setPendingRevert(null);
    stickRef.current = true;
  }, [activeSessionId]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element || !stickRef.current) {
      return;
    }
    element.scrollTop = element.scrollHeight;
  }, [messages, busy, permissions, error]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(160, Math.max(44, textarea.scrollHeight))}px`;
  }, [input]);

  const groups = useMemo(() => modelGroups(models), [models]);
  const currentModel = models.find((model) => sameAssistantModel(model, selectedModel));
  const canSend = Boolean(selectedModel) && !busy && status.state === 'ready';
  const sessionTitle = assistantSessionLabel(activeSession);

  const handleSend = async () => {
    const value = input.trim();
    if (!value || !canSend) {
      return;
    }
    const ok = await send(value);
    if (ok) {
      setInput('');
      stickRef.current = true;
    }
  };

  const confirmRevert = async () => {
    if (!pendingRevert) {
      return;
    }
    const target = messages.find(
      (message) => message.id === pendingRevert && message.role === 'user'
    );
    const text = target?.text ?? '';
    const ok = await revertTo(pendingRevert);
    if (!ok) {
      return;
    }
    setPendingRevert(null);
    if (text) {
      setInput(text);
      window.requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (textarea) {
          textarea.focus();
          textarea.setSelectionRange(textarea.value.length, textarea.value.length);
        }
      });
    }
  };

  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = widthRef.current;
    let lastWidth = startWidth;
    setResizing(true);
    const move = (moveEvent: PointerEvent) => {
      lastWidth = Math.max(
        320,
        Math.min(560, startWidth + startX - moveEvent.clientX)
      );
      onWidthChange(lastWidth);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      setResizing(false);
      onWidthCommit(lastWidth);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  return (
    <aside className={`assistant-sidebar${resizing ? ' resizing' : ''}`} style={{ width }}>
      <div
        className="assistant-resizer"
        role="separator"
        aria-orientation="vertical"
        onPointerDown={startResize}
      />
      <header className="assistant-header">
        <div className="assistant-heading">
          <span className="assistant-heading-title" title={sessionTitle}>
            {sessionTitle}
          </span>
        </div>
        <div className="assistant-header-actions">
          <button
            type="button"
            className="icon-button"
            title="新对话"
            onClick={() => void newSession()}
            disabled={!selectedModel}
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            className={`icon-button${historyOpen ? ' active' : ''}`}
            title="会话历史"
            onClick={() => {
              setHistoryOpen((value) => !value);
              setDeleteArmed(null);
            }}
          >
            <History size={15} />
          </button>
          <button
            type="button"
            className="icon-button"
            title="助手设置"
            onClick={onOpenSettings}
          >
            <Settings2 size={15} />
          </button>
          <button type="button" className="icon-button" title="关闭助手" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
      </header>

      {historyOpen && (
        <>
          <div
            className="assistant-popover-scrim"
            onPointerDown={() => {
              setHistoryOpen(false);
              setDeleteArmed(null);
            }}
          />
          <div className="assistant-history" role="dialog" aria-label="会话历史">
            <div className="assistant-history-head">
              <span>会话历史</span>
              <button
                type="button"
                className="text-button"
                disabled={!selectedModel}
                onClick={() => {
                  void newSession();
                  setHistoryOpen(false);
                }}
              >
                <Plus size={12} />
                新对话
              </button>
            </div>
            <div className="assistant-history-list">
              {sessions.length === 0 && (
                <div className="assistant-history-empty">还没有会话</div>
              )}
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className={`assistant-history-row${
                    session.id === activeSessionId ? ' active' : ''
                  }`}
                >
                  <button
                    type="button"
                    className="assistant-history-main"
                    onClick={() => {
                      selectSession(session.id);
                      setHistoryOpen(false);
                      setDeleteArmed(null);
                    }}
                  >
                    <span className="assistant-history-title">
                      {assistantSessionLabel(session)}
                      {session.busy && <span className="assistant-busy-dot" />}
                    </span>
                    <span className="assistant-history-meta">
                      {assistantSessionDate(session.updatedAt)}
                      {session.model
                        ? ` · ${
                            models.find((model) =>
                              sameAssistantModel(model, session.model)
                            )?.providerName ??
                            assistantProviderLabel(session.model.providerID)
                          }`
                        : ''}
                    </span>
                  </button>
                  {deleteArmed === session.id ? (
                    <button
                      type="button"
                      className="assistant-history-delete confirm"
                      title="再点一次确认删除"
                      onClick={() => {
                        setDeleteArmed(null);
                        void deleteSession(session.id);
                      }}
                    >
                      <Check size={13} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="assistant-history-delete"
                      title={session.busy ? '会话运行中, 暂时不能删除' : '删除会话'}
                      disabled={session.busy}
                      onClick={() => setDeleteArmed(session.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {models.length === 0 && status.state !== 'starting' && (
        <div className="assistant-setup-hint">
          <KeyRound size={15} />
          <div>
            <strong>还没有可用模型</strong>
            <span>配置提供商和 API Key 后即可开始对话。</span>
          </div>
          <button type="button" className="button small" onClick={onOpenSettings}>
            去设置
          </button>
        </div>
      )}

      <div
        className="assistant-scroll"
        ref={scrollRef}
        onScroll={(event) => {
          const element = event.currentTarget;
          stickRef.current =
            element.scrollHeight - element.scrollTop - element.clientHeight < 80;
        }}
      >
        {!initialized || (loadingSession && messages.length === 0) ? (
          <div className="assistant-loading">
            <Loader2 size={18} className="spin" />
            <span>正在载入会话</span>
          </div>
        ) : messages.length === 0 && permissions.length === 0 ? (
          <div className="assistant-empty">
            <div className="assistant-empty-icon">
              <Sparkles size={24} />
            </div>
            <h2>一起构建这个世界</h2>
            <p>
              助手可以读写世界文档、调用工具, 也可以先陪你梳理设定。对话记录保存在本地。
            </p>
            <div className="assistant-empty-notes">
              <span>Enter 发送</span>
              <span>Shift + Enter 换行</span>
            </div>
          </div>
        ) : (
          <div className="assistant-messages">
            {messages.map((message) => (
              <MessageRow
                key={message.id}
                message={message}
                disabled={busy || loadingSession}
                busy={busy}
                onRevert={(messageID) => setPendingRevert(messageID)}
              />
            ))}
            {permissions.map((request) => (
              <PermissionCard
                key={request.id}
                request={request}
                onReply={(requestID, decision) =>
                  void replyPermission(request.sessionID, requestID, decision)
                }
              />
            ))}
          </div>
        )}
      </div>

      <div className="assistant-composer-wrap">
        {pendingRevert && (
          <div className="assistant-revert">
            <div>
              <RotateCcw size={13} />
              <span>回滚会删除这条消息及其之后的内容, 文件修改不会被撤销。</span>
            </div>
            <div className="assistant-revert-actions">
              <button
                type="button"
                className="button small"
                onClick={() => setPendingRevert(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="button small danger"
                onClick={() => void confirmRevert()}
              >
                回滚
              </button>
            </div>
          </div>
        )}
        {error && (
          <div className="assistant-error-bar">
            <AlertCircle size={13} />
            <span>{error}</span>
            <button type="button" className="text-button" onClick={dismissError}>
              关闭
            </button>
          </div>
        )}
        <div className="assistant-composer">
          <textarea
            ref={textareaRef}
            className="assistant-input"
            value={input}
            rows={1}
            placeholder={
              selectedModel
                ? '描述你想写的内容, 或让助手查看世界文档'
                : '请先在设置中配置提供商'
            }
            disabled={!selectedModel}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) {
                return;
              }
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void handleSend();
              }
            }}
          />
          <div className="assistant-composer-footer">
            <label className="assistant-model-picker">
              <ChevronDown size={12} />
              <select
                className="assistant-model-select"
                aria-label="选择模型"
                value={assistantModelKey(selectedModel)}
                disabled={models.length === 0 || busy || status.state !== 'ready'}
                title={
                  currentModel
                    ? `${currentModel.providerName} / ${currentModel.name}`
                    : '选择模型'
                }
                onChange={(event) => {
                  const model = models.find(
                    (item) => assistantModelKey(item) === event.target.value
                  );
                  if (model) {
                    void switchModel({
                      providerID: model.providerID,
                      modelID: model.modelID
                    });
                  }
                }}
              >
                {models.length === 0 && <option value="">没有可用模型</option>}
                {groups.map((group) => (
                  <optgroup key={group.providerID} label={group.providerName}>
                    {group.models.map((model) => (
                      <option
                        key={assistantModelKey(model)}
                        value={assistantModelKey(model)}
                      >
                        {model.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            {busy ? (
              <button
                type="button"
                className="assistant-send stop"
                title="停止生成"
                disabled={status.state !== 'ready'}
                onClick={() => void stop()}
              >
                <Square size={13} />
              </button>
            ) : (
              <button
                type="button"
                className="assistant-send"
                title="发送"
                disabled={!input.trim() || !canSend}
                onClick={() => void handleSend()}
              >
                <Send size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}