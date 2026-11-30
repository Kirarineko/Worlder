import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronsDownUp,
  ChevronRight,
  Copy,
  FolderLock,
  GitBranch,
  History,
  KeyRound,
  Loader2,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings2,
  Shield,
  ShieldAlert,
  Sparkles,
  Square,
  Terminal,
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
  AssistantAttachment,
  AssistantMessage,
  AssistantModelInfo,
  AssistantPermissionRequest,
  AssistantQuestion,
  AssistantQuestionAnswer,
  AssistantQuestionField,
  AssistantSessionSummary,
  AssistantSkill,
  AssistantToolPart
} from '@shared/assistant';
import { useAssistant } from '../state/useAssistant';
import { AssistantAttachmentList } from './AssistantAttachments';
import { AssistantQuestionComposer } from './AssistantQuestionComposer';
import { AssistantToolDetails } from './AssistantToolResult';
import { ChatMarkdown } from './ChatMarkdown';

interface Props {
  width: number;
  onWidthChange: (width: number) => void;
  onWidthCommit: (width: number) => void;
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenAttachment: (attachment: AssistantAttachment) => void;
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

function formatContextTokens(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '0';
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(Math.round(value));
}

const CONTEXT_RING_RADIUS = 7;
const CONTEXT_RING_CIRCUMFERENCE = 2 * Math.PI * CONTEXT_RING_RADIUS;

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
          <AssistantToolDetails tool={tool} />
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

function PendingReasoningCard() {
  return (
    <div className="assistant-message assistant-message-assistant">
      <details className="assistant-reasoning assistant-reasoning-pending">
        <summary>
          <span className="assistant-reasoning-pending-dot" />
          思考过程
        </summary>
        <div>正在等待模型响应...</div>
      </details>
    </div>
  );
}

function MessageRow({
  message,
  disabled,
  busy,
  onRevert,
  onOpenAttachment
}: {
  message: AssistantMessage;
  disabled: boolean;
  busy: boolean;
  onRevert: (messageID: string) => void;
  onOpenAttachment: (attachment: AssistantAttachment) => void;
}) {
  if (message.role === 'user') {
    return (
      <div className="assistant-message assistant-message-user">
        <div className="assistant-user-bubble">
          {message.attachments && message.attachments.length > 0 && (
            <AssistantAttachmentList
              attachments={message.attachments}
              onOpenFile={onOpenAttachment}
            />
          )}
          {message.text && (
            <div className="assistant-user-text">{message.text}</div>
          )}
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
  if (message.role === 'compaction') {
    return (
      <div className="assistant-compaction-divider">
        <span>{message.text}</span>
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

function permissionActionLabel(action: string): string {
  if (action === 'external_directory') {
    return '外部路径';
  }
  if (action === 'shell') {
    return 'shell';
  }
  if (action === 'read') {
    return '读取';
  }
  if (action === 'edit') {
    return '编辑';
  }
  return action;
}

function PermissionCard({
  request,
  onReply
}: {
  request: AssistantPermissionRequest;
  onReply: (requestID: string, decision: 'once' | 'always' | 'reject') => void;
}) {
  const external = request.action === 'external_directory';
  const shell = request.action === 'shell';
  const extraScope =
    external || shell
      ? request.scope.filter((scope) => !request.resources.includes(scope))
      : [];
  return (
    <div className="assistant-permission">
      <div className="assistant-permission-head">
        {external ? (
          <FolderLock size={14} />
        ) : shell ? (
          <Terminal size={14} />
        ) : (
          <KeyRound size={14} />
        )}
        <span>
          {external
            ? '访问工作区外的路径'
            : shell
              ? '执行 shell 命令'
              : '需要确认'}
        </span>
        <span className="assistant-permission-action">
          {permissionActionLabel(request.action)}
        </span>
      </div>
      {external || shell ? (
        <p>
          {request.message ||
            (external
              ? '助手正在请求访问当前世界之外的路径.'
              : '助手请求执行以下命令.')}
        </p>
      ) : (
        request.message && <p>{request.message}</p>
      )}
      {request.resources.length > 0 && (
        <div className="assistant-permission-resources">
          {request.resources.map((resource) => (
            <code key={resource}>{resource}</code>
          ))}
        </div>
      )}
      {extraScope.length > 0 && (
        <div className="assistant-permission-scope">
          <span>
            {shell ? '始终允许时记住的命令范围' : '始终允许时记住的范围'}
          </span>
          {extraScope.map((scope) => (
            <code key={scope}>{scope}</code>
          ))}
        </div>
      )}
      <div className="assistant-permission-actions">
        <button type="button" className="button primary" onClick={() => onReply(request.id, 'once')}>
          允许一次
        </button>
        <button type="button" className="button" onClick={() => onReply(request.id, 'always')}>
          {external ? '此目录在此工作区始终允许' : '始终允许'}
        </button>
        <button
          type="button"
          className="button danger-ghost"
          onClick={() => onReply(request.id, 'reject')}
        >
          {external || shell ? '禁止' : '拒绝'}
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
  onOpenSettings,
  onOpenAttachment
}: Props) {
  const assistant = useAssistant();
  const {
    status,
    models,
    agents,
    skills,
    sessions,
    activeSession,
    activeSessionId,
    selectedModel,
    selectedAgent,
    accessMode,
    messages,
    permissions,
    questions,
    busy,
    compacting,
    contextTokens,
    loadingSession,
    error,
    initialized,
    selectSession,
    newSession,
    deleteSession,
    renameSession,
    forkSession,
    setSessionPinned,
    send,
    stop,
    compactContext,
    switchModel,
    switchAgent,
    setAccessMode,
    revertTo,
    replyPermission,
    replyQuestion,
    cancelQuestion,
    dismissError
  } = assistant;
  const [input, setInput] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState<string | null>(null);
  const [pendingRevert, setPendingRevert] = useState<string | null>(null);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [pickerProvider, setPickerProvider] = useState('');
  const [pickerModelKey, setPickerModelKey] = useState('');
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyMenu, setHistoryMenu] = useState<{
    sessionID: string;
    x: number;
    y: number;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<AssistantSessionSummary | null>(
    null
  );
  const [renameValue, setRenameValue] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [accessSaving, setAccessSaving] = useState(false);
  const [skillQuery, setSkillQuery] = useState('');
  const [skillTip, setSkillTip] = useState<{
    skill: AssistantSkill;
    left: number;
    top: number;
  } | null>(null);
  const [attachments, setAttachments] = useState<AssistantAttachment[]>([]);
  const [pickedSkills, setPickedSkills] = useState<AssistantSkill[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [contextOpen, setContextOpen] = useState(false);
  const [contextClicks, setContextClicks] = useState(0);
  const [contextDeadline, setContextDeadline] = useState(0);
  const [resizing, setResizing] = useState(false);
  const activeQuestion = questions[0] ?? null;
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const modelPickerRef = useRef<HTMLDivElement>(null);
  const modelTriggerRef = useRef<HTMLButtonElement>(null);
  const contextRef = useRef<HTMLDivElement>(null);
  const plusRef = useRef<HTMLDivElement>(null);
  const skillTipTimerRef = useRef<number | null>(null);
  const historyMenuRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const widthRef = useRef(width);
  widthRef.current = width;

  useEffect(() => {
    setInput('');
    setHistoryOpen(false);
    setHistoryQuery('');
    setDeleteArmed(null);
    setPendingRevert(null);
    setModelPickerOpen(false);
    setPlusOpen(false);
    setAttachments([]);
    setPickedSkills([]);
    setAttachmentError(null);
    setHistoryMenu(null);
    setRenameTarget(null);
    setContextOpen(false);
    setContextClicks(0);
    setContextDeadline(0);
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

  useEffect(() => {
    if (!modelPickerOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        modelPickerRef.current?.contains(target) ||
        modelTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setModelPickerOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModelPickerOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [modelPickerOpen]);

  useEffect(() => {
    if (busy || status.state !== 'ready') {
      setModelPickerOpen(false);
      setPlusOpen(false);
    }
  }, [busy, status.state]);

  useEffect(() => {
    if (activeQuestion) {
      setModelPickerOpen(false);
      setPlusOpen(false);
      setContextOpen(false);
      setContextClicks(0);
      setContextDeadline(0);
    }
  }, [activeQuestion]);

  useEffect(() => {
    if (!contextOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!contextRef.current?.contains(event.target as Node)) {
        setContextOpen(false);
        setContextClicks(0);
        setContextDeadline(0);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setContextOpen(false);
        setContextClicks(0);
        setContextDeadline(0);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [contextOpen]);

  useEffect(() => {
    if (!contextOpen || contextClicks === 0 || contextDeadline === 0) {
      return;
    }
    const delay = Math.max(0, contextDeadline - Date.now());
    const timer = window.setTimeout(() => {
      setContextClicks(0);
      setContextDeadline(0);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [contextOpen, contextClicks, contextDeadline]);

  useEffect(() => {
    if (plusOpen) {
      return;
    }
    if (skillTipTimerRef.current !== null) {
      window.clearTimeout(skillTipTimerRef.current);
      skillTipTimerRef.current = null;
    }
    setSkillQuery('');
    setSkillTip(null);
  }, [plusOpen]);

  useEffect(() => {
    return () => {
      if (skillTipTimerRef.current !== null) {
        window.clearTimeout(skillTipTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!plusOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!plusRef.current?.contains(event.target as Node)) {
        setPlusOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPlusOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [plusOpen]);

  useEffect(() => {
    if (!historyMenu) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!historyMenuRef.current?.contains(event.target as Node)) {
        setHistoryMenu(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHistoryMenu(null);
      }
    };
    const close = () => setHistoryMenu(null);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [historyMenu]);

  const groups = useMemo(() => modelGroups(models), [models]);
  const currentModel = models.find((model) => sameAssistantModel(model, selectedModel));
  const activeAgent =
    agents.find((agent) => agent.id === selectedAgent) ?? agents[0] ?? null;
  const activeAgentIndex = activeAgent
    ? agents.findIndex((agent) => agent.id === activeAgent.id)
    : -1;
  const nextAgent =
    agents.length > 1
      ? agents[(activeAgentIndex + 1 + agents.length) % agents.length]
      : null;
  const visibleSessions = useMemo(() => {
    const query = historyQuery.trim().toLowerCase();
    return sessions
      .filter(
        (session) =>
          !query ||
          assistantSessionLabel(session).toLowerCase().includes(query)
      )
      .sort(
        (left, right) =>
          Number(right.pinned) - Number(left.pinned) ||
          right.updatedAt - left.updatedAt
      );
  }, [sessions, historyQuery]);
  const historyMenuSession = historyMenu
    ? sessions.find((session) => session.id === historyMenu.sessionID) ?? null
    : null;
  const visibleSkills = useMemo(() => {
    const query = skillQuery.trim().toLowerCase();
    return skills.filter(
      (skill) =>
        !query ||
        skill.name.toLowerCase().includes(query) ||
        skill.description.toLowerCase().includes(query)
    );
  }, [skills, skillQuery]);
  const currentEffort =
    selectedModel?.variant && currentModel?.variants.includes(selectedModel.variant)
      ? selectedModel.variant
      : '';
  const pickerGroup =
    groups.find((group) => group.providerID === pickerProvider) ?? groups[0] ?? null;
  const pickerModel =
    pickerGroup?.models.find(
      (model) => assistantModelKey(model) === pickerModelKey
    ) ?? null;
  const pickerModelSelected = Boolean(
    pickerModel && sameAssistantModel(pickerModel, selectedModel)
  );
  const canSend =
    Boolean(selectedModel) && !busy && !accessSaving && status.state === 'ready';
  const sessionTitle = assistantSessionLabel(activeSession);
  const contextLimit = currentModel?.contextLimit ?? 0;
  const contextPercent =
    contextLimit > 0
      ? Math.min(100, Math.max(0, (contextTokens / contextLimit) * 100))
      : 0;
  const contextPercentLabel =
    contextLimit > 0
      ? `${contextPercent >= 10 ? Math.round(contextPercent) : contextPercent.toFixed(1).replace(/\.0$/, '')}%`
      : '--';
  const canCompactContext =
    Boolean(activeSessionId) &&
    !busy &&
    !compacting &&
    status.state === 'ready';
  const contextHint = compacting
    ? '正在压缩上下文...'
    : !activeSessionId
      ? '发送第一条消息后可以压缩上下文.'
      : busy
        ? '会话运行中, 结束后才能压缩上下文.'
        : contextClicks === 1
          ? '再点 2 次触发上下文压缩 (共 3 次, 防误触).'
          : contextClicks === 2
            ? '再点 1 次触发上下文压缩 (共 3 次, 防误触).'
            : '连续点击环形按钮 3 次触发上下文压缩.';

  const toggleModelPicker = () => {
    setPlusOpen(false);
    setContextOpen(false);
    setContextClicks(0);
    setContextDeadline(0);
    if (modelPickerOpen) {
      setModelPickerOpen(false);
      return;
    }
    if (!currentModel || models.length === 0 || busy || status.state !== 'ready') {
      return;
    }
    setPickerProvider(currentModel.providerID);
    setPickerModelKey(assistantModelKey(currentModel));
    setModelPickerOpen(true);
  };

  const chooseProvider = (providerID: string) => {
    setPickerProvider(providerID);
    setPickerModelKey(
      currentModel?.providerID === providerID
        ? assistantModelKey(currentModel)
        : ''
    );
  };

  const choosePickerModel = (model: AssistantModelInfo) => {
    setPickerProvider(model.providerID);
    setPickerModelKey(assistantModelKey(model));
    void switchModel({
      providerID: model.providerID,
      modelID: model.modelID
    });
  };

  const choosePickerEffort = (effort: string) => {
    if (!pickerModel) {
      return;
    }
    void switchModel({
      providerID: pickerModel.providerID,
      modelID: pickerModel.modelID,
      ...(effort ? { variant: effort } : {})
    });
  };

  const togglePlusMenu = () => {
    setModelPickerOpen(false);
    setContextOpen(false);
    setContextClicks(0);
    setContextDeadline(0);
    setPlusOpen((value) => !value);
  };

  const handleContextClick = () => {
    setModelPickerOpen(false);
    setPlusOpen(false);
    const now = Date.now();
    if (!contextOpen) {
      setContextOpen(true);
      if (canCompactContext) {
        setContextClicks(1);
        setContextDeadline(now + 2500);
      } else {
        setContextClicks(0);
        setContextDeadline(0);
      }
      return;
    }
    if (!canCompactContext) {
      setContextClicks(0);
      setContextDeadline(0);
      return;
    }
    if (contextClicks === 0 || now > contextDeadline) {
      setContextClicks(1);
      setContextDeadline(now + 2500);
      return;
    }
    const next = contextClicks + 1;
    if (next >= 3) {
      setContextClicks(0);
      setContextDeadline(0);
      void compactContext();
      return;
    }
    setContextClicks(next);
    setContextDeadline(now + 2500);
  };

  const changeAccessMode = async (mode: 'standard' | 'full') => {
    if (accessSaving) {
      return;
    }
    setAccessSaving(true);
    try {
      await setAccessMode(mode);
    } finally {
      setAccessSaving(false);
    }
  };

  const toggleAccessMode = async () => {
    await changeAccessMode(accessMode === 'full' ? 'standard' : 'full');
  };

  const pickAttachments = async () => {
    setAttachmentError(null);
    try {
      const files = await window.worlder.assistantPickAttachments();
      if (files.length > 0) {
        setAttachments((current) => {
          const seen = new Set(current.map((file) => file.uri));
          return [
            ...current,
            ...files.filter((file) => !seen.has(file.uri))
          ];
        });
      }
      setPlusOpen(false);
    } catch (nextError) {
      setAttachmentError(
        nextError instanceof Error ? nextError.message : String(nextError)
      );
    }
  };

  const toggleSkill = (skill: AssistantSkill) => {
    setPickedSkills((current) =>
      current.some((item) => item.id === skill.id)
        ? current.filter((item) => item.id !== skill.id)
        : [...current, skill]
    );
  };

  const clearSkillTip = () => {
    if (skillTipTimerRef.current !== null) {
      window.clearTimeout(skillTipTimerRef.current);
      skillTipTimerRef.current = null;
    }
    setSkillTip(null);
  };

  const scheduleSkillTip = (
    element: HTMLElement,
    skill: AssistantSkill
  ) => {
    clearSkillTip();
    if (!skill.description) {
      return;
    }
    skillTipTimerRef.current = window.setTimeout(() => {
      const rect = element.getBoundingClientRect();
      const width = 260;
      let left = rect.left - width - 8;
      if (left < 8) {
        left = Math.min(window.innerWidth - width - 8, rect.right + 8);
      }
      const estimate = Math.min(
        320,
        44 + Math.ceil(skill.description.length / 30) * 16
      );
      setSkillTip({
        skill,
        left: Math.max(8, left),
        top: Math.max(
          8,
          Math.min(rect.top, window.innerHeight - estimate - 8)
        )
      });
    }, 650);
  };

  const cycleAgent = () => {
    if (!nextAgent || busy || status.state !== 'ready') {
      return;
    }
    void switchAgent(nextAgent.id);
  };

  const openHistoryMenu = (
    event: React.MouseEvent,
    session: AssistantSessionSummary
  ) => {
    event.preventDefault();
    event.stopPropagation();
    setHistoryMenu({
      sessionID: session.id,
      x: Math.min(event.clientX, window.innerWidth - 180),
      y: Math.min(event.clientY, window.innerHeight - 150)
    });
  };

  const togglePinned = async (session: AssistantSessionSummary) => {
    setHistoryMenu(null);
    await setSessionPinned(session.id, !session.pinned);
  };

  const branchSession = async (session: AssistantSessionSummary) => {
    setHistoryMenu(null);
    setHistoryOpen(false);
    await forkSession(session.id);
  };

  const beginRename = (session: AssistantSessionSummary) => {
    setHistoryMenu(null);
    setRenameTarget(session);
    setRenameValue(assistantSessionLabel(session));
  };

  const submitRename = async () => {
    if (!renameTarget || !renameValue.trim() || renameSaving) {
      return;
    }
    setRenameSaving(true);
    const ok = await renameSession(renameTarget.id, renameValue.trim());
    setRenameSaving(false);
    if (ok) {
      setRenameTarget(null);
    }
  };

  const handleSend = async () => {
    const value = input.trim();
    if (
      (!value && attachments.length === 0 && pickedSkills.length === 0) ||
      !canSend
    ) {
      return;
    }
    const ok = await send(
      value,
      attachments,
      pickedSkills.map((skill) => skill.id)
    );
    if (ok) {
      setInput('');
      setAttachments([]);
      setPickedSkills([]);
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
            onClick={() => {
              setModelPickerOpen(false);
              void newSession();
            }}
            disabled={!selectedModel}
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            className={`icon-button${historyOpen ? ' active' : ''}`}
            title="会话历史"
            onClick={() => {
              setModelPickerOpen(false);
              setPlusOpen(false);
              if (historyOpen) {
                setHistoryQuery('');
                setHistoryMenu(null);
              }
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
            onClick={() => {
              setModelPickerOpen(false);
              setPlusOpen(false);
              onOpenSettings();
            }}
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
              setHistoryQuery('');
              setHistoryMenu(null);
              setDeleteArmed(null);
            }}
          />
          <div className="assistant-history" role="dialog" aria-label="会话历史">
            <div className="assistant-history-head">
              <span>会话历史</span>
              <div className="assistant-history-search">
                <Search size={12} />
                <input
                  value={historyQuery}
                  placeholder="搜索会话"
                  onChange={(event) => setHistoryQuery(event.target.value)}
                />
                {historyQuery && (
                  <button
                    type="button"
                    className="assistant-history-search-clear"
                    title="清除搜索"
                    onClick={() => setHistoryQuery('')}
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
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
              {sessions.length > 0 && visibleSessions.length === 0 && (
                <div className="assistant-history-empty">没有匹配的会话</div>
              )}
              {visibleSessions.map((session) => (
                <div
                  key={session.id}
                  className={`assistant-history-row${
                    session.id === activeSessionId ? ' active' : ''
                  }`}
                  onContextMenu={(event) => openHistoryMenu(event, session)}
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
                      {session.pinned && (
                        <Pin size={10} className="assistant-history-pin" />
                      )}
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
          {historyMenuSession && historyMenu && (
            <div
              ref={historyMenuRef}
              className="assistant-history-context"
              role="menu"
              style={{
                left: historyMenu.x,
                top: historyMenu.y
              }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => void togglePinned(historyMenuSession)}
              >
                <Pin size={13} />
                {historyMenuSession.pinned ? '取消置顶' : '置顶'}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void branchSession(historyMenuSession)}
              >
                <GitBranch size={13} />
                分支
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => beginRename(historyMenuSession)}
              >
                <Pencil size={13} />
                重命名
              </button>
            </div>
          )}
        </>
      )}

      {renameTarget && (
        <div
          className="modal-overlay"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) {
              setRenameTarget(null);
            }
          }}
        >
          <div
            className="modal assistant-rename-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="assistant-rename-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setRenameTarget(null);
              }
            }}
          >
            <h2 id="assistant-rename-title" className="modal-title">
              重命名会话
            </h2>
            <p className="modal-description">输入新的会话标题.</p>
            <input
              className="input"
              autoFocus
              value={renameValue}
              maxLength={120}
              onChange={(event) => setRenameValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void submitRename();
                }
              }}
            />
            <div className="modal-actions">
              <button
                type="button"
                className="button"
                disabled={renameSaving}
                onClick={() => setRenameTarget(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="button primary"
                disabled={!renameValue.trim() || renameSaving}
                onClick={() => void submitRename()}
              >
                {renameSaving ? (
                  <Loader2 size={12} className="spin" />
                ) : (
                  <Check size={12} />
                )}
                保存
              </button>
            </div>
          </div>
        </div>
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
        ) : messages.length === 0 && permissions.length === 0 && !busy ? (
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
                onOpenAttachment={onOpenAttachment}
              />
            ))}
            {busy &&
              (messages.length === 0 ||
                messages[messages.length - 1]?.role === 'user') && (
                <PendingReasoningCard />
              )}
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
        {accessMode === 'full' && (
          <div className="assistant-access-banner">
            <ShieldAlert size={12} />
            <span>完全访问模式已开启, 危险 shell 命令仍会被拦截.</span>
            <button
              type="button"
              className="text-button"
              disabled={busy || accessSaving}
              onClick={() => void changeAccessMode('standard')}
            >
              切回标准
            </button>
          </div>
        )}
        {!activeQuestion &&
          (attachments.length > 0 || pickedSkills.length > 0) && (
            <div className="assistant-attachment-bubble">
              <AssistantAttachmentList
                attachments={attachments}
                removable
                onRemove={(file) =>
                  setAttachments((current) =>
                    current.filter((item) => item.uri !== file.uri)
                  )
                }
                onOpenFile={onOpenAttachment}
              />
              {pickedSkills.length > 0 && (
                <div className="assistant-attachment-skills">
                  {pickedSkills.map((skill) => (
                    <button
                      type="button"
                      className="assistant-attachment-chip skill"
                      key={skill.id}
                      title={skill.description || '点击移除 Skill'}
                      onClick={() =>
                        setPickedSkills((current) =>
                          current.filter((item) => item.id !== skill.id)
                        )
                      }
                    >
                      <Sparkles size={11} />
                      <span>{skill.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        {activeQuestion ? (
          <AssistantQuestionComposer
            key={activeQuestion.id}
            question={activeQuestion}
            onSubmit={(answer) => replyQuestion(activeQuestion.id, answer)}
            onCancel={() => cancelQuestion(activeQuestion.id)}
          />
        ) : (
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
          {attachmentError && (
            <div className="assistant-composer-error">
              <AlertCircle size={12} />
              <span>{attachmentError}</span>
              <button
                type="button"
                className="text-button"
                onClick={() => setAttachmentError(null)}
              >
                关闭
              </button>
            </div>
          )}
          <div className="assistant-composer-footer">
            <div className="assistant-context" ref={contextRef}>
              <button
                type="button"
                className={`assistant-context-ring${
                  contextClicks > 0 ? ' armed' : ''
                }${compacting ? ' compacting' : ''}`}
                title={`上下文占用 ${contextPercentLabel} (${formatContextTokens(
                  contextTokens
                )} / ${
                  contextLimit > 0 ? formatContextTokens(contextLimit) : '未知'
                })`}
                aria-label="上下文占用和压缩"
                aria-expanded={contextOpen}
                onClick={handleContextClick}
              >
                <svg
                  className="assistant-context-ring-chart"
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                >
                  <circle
                    className="assistant-context-ring-track"
                    cx="10"
                    cy="10"
                    r={CONTEXT_RING_RADIUS}
                  />
                  <circle
                    className="assistant-context-ring-value"
                    cx="10"
                    cy="10"
                    r={CONTEXT_RING_RADIUS}
                    strokeDasharray={`${
                      (contextPercent / 100) * CONTEXT_RING_CIRCUMFERENCE
                    } ${CONTEXT_RING_CIRCUMFERENCE}`}
                    transform="rotate(-90 10 10)"
                  />
                </svg>
                <ChevronsDownUp size={8} strokeWidth={2.2} />
              </button>
              {contextOpen && (
                <div
                  className="assistant-context-popover"
                  role="dialog"
                  aria-label="上下文占用"
                >
                  <div className="assistant-context-popover-head">
                    <span>上下文占用</span>
                    <span>{contextPercentLabel}</span>
                  </div>
                  <div className="assistant-context-popover-value">
                    <strong>{formatContextTokens(contextTokens)}</strong>
                    <span>
                      /{' '}
                      {contextLimit > 0
                        ? formatContextTokens(contextLimit)
                        : '未知'}
                    </span>
                  </div>
                  <div className="assistant-context-meter">
                    <span style={{ width: `${contextPercent}%` }} />
                  </div>
                  <p>{contextHint}</p>
                </div>
              )}
            </div>
            <button
              ref={modelTriggerRef}
              type="button"
              className={`assistant-model-trigger${modelPickerOpen ? ' open' : ''}`}
              aria-label="选择模型"
              aria-expanded={modelPickerOpen}
              disabled={models.length === 0 || busy || status.state !== 'ready'}
              title={
                currentModel
                  ? `${currentModel.providerName} / ${currentModel.name}${
                      currentEffort ? ` / ${currentEffort}` : ''
                    }`
                  : '选择模型'
              }
              onClick={toggleModelPicker}
            >
              <span className="assistant-model-trigger-name">
                {currentModel?.name ?? '没有可用模型'}
              </span>
              {currentEffort && (
                <span className="assistant-model-trigger-effort">{currentEffort}</span>
              )}
            </button>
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
                disabled={
                  (!input.trim() &&
                    attachments.length === 0 &&
                    pickedSkills.length === 0) ||
                  !canSend
                }
                onClick={() => void handleSend()}
              >
                <Send size={14} />
              </button>
            )}
            <div className="assistant-plus-wrap" ref={plusRef}>
              <button
                type="button"
                className={`assistant-composer-action${plusOpen ? ' active' : ''}`}
                title="添加文件或 Skill"
                aria-expanded={plusOpen}
                onClick={togglePlusMenu}
              >
                <Plus size={15} />
              </button>
              {plusOpen && (
                <div
                  className="assistant-plus-menu"
                  role="menu"
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="assistant-plus-action"
                    onClick={() => void pickAttachments()}
                  >
                    <Paperclip size={13} />
                    添加文件或图片
                  </button>
                  <div className="assistant-plus-divider" />
                  <button
                    type="button"
                    role="switch"
                    aria-checked={accessMode === 'full'}
                    className={`assistant-plus-access${
                      accessMode === 'full' ? ' on' : ''
                    }`}
                    disabled={busy || status.state !== 'ready' || accessSaving}
                    onClick={() => void toggleAccessMode()}
                  >
                    {accessMode === 'full' ? (
                      <ShieldAlert size={13} />
                    ) : (
                      <Shield size={13} />
                    )}
                    <span className="assistant-plus-access-text">
                      <span>完全访问模式</span>
                      <span>
                        {accessMode === 'full'
                          ? '常规操作不再询问, 危险命令仍会拦截'
                          : '执行 shell 命令前会询问'}
                      </span>
                    </span>
                    <span className="assistant-plus-switch">
                      <span />
                    </span>
                  </button>
                  <div className="assistant-plus-divider" />
                  <div className="assistant-plus-label">Skills</div>
                  <div className="assistant-plus-search">
                    <Search size={11} />
                    <input
                      value={skillQuery}
                      placeholder="搜索 Skill"
                      onChange={(event) => setSkillQuery(event.target.value)}
                    />
                  </div>
                  <div
                    className="assistant-plus-skills"
                    onScroll={clearSkillTip}
                  >
                    {skills.length === 0 ? (
                      <div className="assistant-plus-empty">没有可用 Skill</div>
                    ) : visibleSkills.length === 0 ? (
                      <div className="assistant-plus-empty">没有匹配的 Skill</div>
                    ) : (
                      visibleSkills.map((skill) => {
                        const selected = pickedSkills.some(
                          (item) => item.id === skill.id
                        );
                        return (
                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={selected}
                            key={skill.id}
                            className={`assistant-plus-skill${
                              selected ? ' selected' : ''
                            }`}
                            onClick={() => toggleSkill(skill)}
                            onMouseEnter={(event) =>
                              scheduleSkillTip(event.currentTarget, skill)
                            }
                            onMouseLeave={clearSkillTip}
                          >
                            <span className="assistant-plus-skill-check">
                              {selected && <Check size={11} />}
                            </span>
                            <span className="assistant-plus-skill-name">
                              {skill.name}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                  {skillTip && (
                    <div
                      className="assistant-skill-tip"
                      style={{
                        left: skillTip.left,
                        top: skillTip.top
                      }}
                    >
                      <span>{skillTip.skill.name}</span>
                      <p>{skillTip.skill.description}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
            {agents.length > 0 && activeAgent && (
              <button
                type="button"
                className="assistant-mode-button"
                title={
                  nextAgent
                    ? `切换到 ${nextAgent.name}`
                    : activeAgent.description || activeAgent.name
                }
                disabled={!nextAgent || busy || status.state !== 'ready'}
                onClick={cycleAgent}
              >
                {activeAgent.name}
              </button>
            )}
          </div>
        {modelPickerOpen && (
          <div
            ref={modelPickerRef}
            className="assistant-model-popover"
            role="dialog"
            aria-label="选择模型和思考强度"
          >
            <div className="assistant-model-popover-panes">
              <div className="assistant-model-providers" role="listbox" aria-label="提供商">
                {groups.map((group) => (
                  <button
                    key={group.providerID}
                    type="button"
                    role="option"
                    aria-selected={pickerGroup?.providerID === group.providerID}
                    className={`assistant-model-provider${
                      pickerGroup?.providerID === group.providerID ? ' active' : ''
                    }`}
                    onClick={() => chooseProvider(group.providerID)}
                  >
                    <span>{group.providerName}</span>
                    <span className="assistant-model-provider-count">
                      {group.models.length}
                    </span>
                  </button>
                ))}
              </div>
              <div className="assistant-model-list" role="listbox" aria-label="模型">
                {!pickerGroup && (
                  <div className="assistant-model-list-empty">没有可用模型</div>
                )}
                {pickerGroup?.models.map((model) => {
                  const active = sameAssistantModel(model, selectedModel);
                  return (
                    <button
                      key={assistantModelKey(model)}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`assistant-model-option${active ? ' active' : ''}`}
                      onClick={() => choosePickerModel(model)}
                    >
                      <span className="assistant-model-option-name">{model.name}</span>
                      <span className="assistant-model-option-meta">
                        {model.name !== model.modelID && (
                          <span className="assistant-model-option-id">{model.modelID}</span>
                        )}
                        {model.variants.length > 0 && (
                          <span className="assistant-model-option-efforts">
                            {model.variants.length} 档
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            {pickerModel && (
              <div className="assistant-model-effort-row">
                <span className="assistant-model-effort-title">思考强度</span>
                {pickerModel.variants.length === 0 ? (
                  <span className="assistant-model-effort-empty">
                    未设置, 可在助手设置里添加
                  </span>
                ) : (
                  <div className="assistant-model-effort-options">
                    <button
                      type="button"
                      className={`assistant-effort-chip${
                        pickerModelSelected && !selectedModel?.variant ? ' active' : ''
                      }`}
                      onClick={() => choosePickerEffort('')}
                    >
                      默认
                    </button>
                    {pickerModel.variants.map((variant) => (
                      <button
                        key={variant}
                        type="button"
                        className={`assistant-effort-chip${
                          pickerModelSelected && selectedModel?.variant === variant
                            ? ' active'
                            : ''
                        }`}
                        onClick={() => choosePickerEffort(variant)}
                      >
                        {variant}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
          </div>
        )}
      </div>
    </aside>
  );
}