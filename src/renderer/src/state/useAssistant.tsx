import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
import {
  appendAssistantDelta,
  appendAssistantUserMessage,
  applyAssistantTool,
  assistantModelKey,
  sameAssistantModel
} from '@shared/assistant';
import type {
  AssistantEvent,
  AssistantMessage,
  AssistantModelInfo,
  AssistantModelRef,
  AssistantPermissionRequest,
  AssistantRuntimeStatus,
  AssistantSessionSummary,
  AssistantSettingsUpdate,
  AssistantSettingsView
} from '@shared/assistant';

interface AssistantContextValue {
  settings: AssistantSettingsView | null;
  status: AssistantRuntimeStatus;
  models: AssistantModelInfo[];
  sessions: AssistantSessionSummary[];
  activeSessionId: string | null;
  activeSession: AssistantSessionSummary | null;
  selectedModel: AssistantModelRef | null;
  messages: AssistantMessage[];
  permissions: AssistantPermissionRequest[];
  busy: boolean;
  loadingSession: boolean;
  savingSettings: boolean;
  error: string | null;
  initialized: boolean;
  saveSettings: (input: AssistantSettingsUpdate) => Promise<void>;
  setDefaultModel: (model: AssistantModelRef | null) => Promise<void>;
  refresh: () => Promise<void>;
  restart: () => Promise<void>;
  selectSession: (sessionID: string) => void;
  newSession: () => Promise<void>;
  deleteSession: (sessionID: string) => Promise<void>;
  send: (text: string) => Promise<boolean>;
  stop: () => Promise<void>;
  switchModel: (model: AssistantModelRef) => Promise<void>;
  revertTo: (messageID: string) => Promise<boolean>;
  replyPermission: (
    sessionID: string,
    requestID: string,
    decision: 'once' | 'always' | 'reject'
  ) => Promise<void>;
  dismissError: () => void;
}

const AssistantContext = createContext<AssistantContextValue | null>(null);

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function upsertSession(
  sessions: AssistantSessionSummary[],
  session: AssistantSessionSummary
): AssistantSessionSummary[] {
  const index = sessions.findIndex((item) => item.id === session.id);
  if (index === -1) {
    return [session, ...sessions];
  }
  return sessions.map((item) => (item.id === session.id ? { ...item, ...session } : item));
}

function firstMatchingModel(
  models: AssistantModelInfo[],
  candidates: Array<AssistantModelRef | null | undefined>
): AssistantModelRef | null {
  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }
    const match = models.find((model) => sameAssistantModel(model, candidate));
    if (match) {
      return { providerID: match.providerID, modelID: match.modelID };
    }
  }
  const first = models[0];
  return first ? { providerID: first.providerID, modelID: first.modelID } : null;
}

export function AssistantProvider({
  worldRoot,
  children
}: {
  worldRoot: string | null;
  children: ReactNode;
}) {
  const [settings, setSettings] = useState<AssistantSettingsView | null>(null);
  const [status, setStatus] = useState<AssistantRuntimeStatus>({
    state: 'idle',
    error: null,
    worldRoot: null,
    sdkVersion: '2.3.2'
  });
  const [models, setModels] = useState<AssistantModelInfo[]>([]);
  const [sessions, setSessions] = useState<AssistantSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<AssistantSessionSummary | null>(null);
  const [selectedModel, setSelectedModel] = useState<AssistantModelRef | null>(null);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [permissions, setPermissions] = useState<AssistantPermissionRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadingSession, setLoadingSession] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

  const activeRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const sendingRef = useRef(false);
  const autoSwitchRef = useRef('');
  const selectedRef = useRef<AssistantModelRef | null>(null);
  const sessionsRef = useRef<AssistantSessionSummary[]>([]);

  activeRef.current = activeSessionId;
  busyRef.current = busy;
  selectedRef.current = selectedModel;
  sessionsRef.current = sessions;

  const refresh = useCallback(async () => {
    const [nextSettings, nextStatus] = await Promise.all([
      window.worlder.assistantSettings(),
      window.worlder.assistantStatus()
    ]);
    setSettings(nextSettings);
    setStatus(nextStatus);
    if (nextStatus.state === 'ready') {
      await window.worlder.assistantModels();
    }
    const list = await window.worlder.assistantListSessions();
    setSessions(list);
    if (!activeRef.current && list[0]) {
      setActiveSessionId(list[0].id);
    }
    setInitialized(true);
  }, []);

  useEffect(() => {
    if (!worldRoot) {
      setInitialized(false);
      setSettings(null);
      setModels([]);
      setSessions([]);
      setActiveSessionId(null);
      setActiveSession(null);
      setSelectedModel(null);
      setMessages([]);
      setPermissions([]);
      setBusy(false);
      setError(null);
      setStatus({ state: 'idle', error: null, worldRoot: null, sdkVersion: '2.3.2' });
      return;
    }
    setInitialized(false);
    setActiveSessionId(null);
    setActiveSession(null);
    setSelectedModel(null);
    setMessages([]);
    setPermissions([]);
    setSessions([]);
    setBusy(false);
    setLoadingSession(false);
    setError(null);
    void refresh().catch((nextError) => {
      setError(messageOf(nextError));
      setInitialized(true);
    });
  }, [worldRoot, refresh]);

  useEffect(() => {
    return window.worlder.onAssistantEvent((event: AssistantEvent) => {
      switch (event.type) {
        case 'status': {
          setStatus(event.status);
          if (event.status.state !== 'ready') {
            setBusy(false);
          }
          if (event.status.state === 'starting') {
            setPermissions([]);
          }
          if (event.status.state === 'ready') {
            setError(null);
          }
          if (event.status.state === 'error') {
            setModels([]);
            setBusy(false);
            if (event.status.error) {
              setError(event.status.error);
            }
          }
          return;
        }
        case 'models': {
          setModels(event.models);
          return;
        }
        case 'sessions': {
          setSessions(event.sessions);
          const current = event.sessions.find(
            (session) => session.id === activeRef.current
          );
          if (!current && activeRef.current) {
            setActiveSessionId(event.sessions[0]?.id ?? null);
          }
          return;
        }
        case 'session': {
          if (event.sessionID === activeRef.current) {
            setMessages(event.messages);
            setActiveSession(event.session);
            setSessions((prev) => upsertSession(prev, event.session));
          } else {
            setSessions((prev) => upsertSession(prev, event.session));
          }
          return;
        }
        case 'user': {
          if (event.sessionID === activeRef.current) {
            setMessages((prev) => appendAssistantUserMessage(prev, event.message));
          }
          return;
        }
        case 'delta': {
          if (event.sessionID === activeRef.current) {
            setMessages((prev) => appendAssistantDelta(prev, event));
          }
          return;
        }
        case 'tool': {
          if (event.sessionID === activeRef.current) {
            setMessages((prev) => applyAssistantTool(prev, event));
          }
          return;
        }
        case 'busy': {
          if (event.sessionID === activeRef.current) {
            setBusy(event.busy);
            if (event.error) {
              setError(event.error);
            }
          }
          setSessions((prev) =>
            prev.map((session) =>
              session.id === event.sessionID ? { ...session, busy: event.busy } : session
            )
          );
          setActiveSession((prev) =>
            prev?.id === event.sessionID ? { ...prev, busy: event.busy } : prev
          );
          return;
        }
        case 'permission': {
          if (event.request.sessionID === activeRef.current) {
            setPermissions((prev) =>
              prev.some((item) => item.id === event.request.id)
                ? prev
                : [...prev, event.request]
            );
          }
          return;
        }
        case 'permission-replied': {
          setPermissions((prev) => prev.filter((item) => item.id !== event.requestID));
          return;
        }
        case 'session-title': {
          setSessions((prev) =>
            prev.map((session) =>
              session.id === event.sessionID
                ? { ...session, title: event.title }
                : session
            )
          );
          setActiveSession((prev) =>
            prev?.id === event.sessionID ? { ...prev, title: event.title } : prev
          );
          return;
        }
        case 'error': {
          if (!event.sessionID || event.sessionID === activeRef.current) {
            setError(event.message);
          }
          return;
        }
        default:
          return;
      }
    });
  }, []);

  useEffect(() => {
    if (models.length === 0) {
      if (selectedRef.current) {
        setSelectedModel(null);
      }
      return;
    }
    const current = selectedRef.current;
    if (current && models.some((model) => sameAssistantModel(model, current))) {
      return;
    }
    setSelectedModel(
      firstMatchingModel(models, [
        activeSession?.model,
        settings?.defaultModel,
        selectedRef.current
      ])
    );
  }, [models, settings?.defaultModel, activeSession?.model]);

  useEffect(() => {
    if (!activeSessionId) {
      setActiveSession(null);
      setMessages([]);
      setPermissions([]);
      setBusy(false);
      return;
    }
    let alive = true;
    setMessages([]);
    setPermissions([]);
    setBusy(false);
    setLoadingSession(true);
    void window.worlder
      .assistantGetSession(activeSessionId)
      .then((snapshot) => {
        if (!alive) {
          return;
        }
        setMessages(snapshot.messages);
        setPermissions(snapshot.permissions);
        setBusy(snapshot.busy);
        setActiveSession(snapshot.session);
        setSessions((prev) => upsertSession(prev, snapshot.session));
        if (snapshot.session.model) {
          setSelectedModel(snapshot.session.model);
        }
      })
      .catch((nextError) => {
        if (alive) {
          setMessages([]);
          setPermissions([]);
          setActiveSession(null);
          setError(messageOf(nextError));
        }
      })
      .finally(() => {
        if (alive) {
          setLoadingSession(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [activeSessionId, worldRoot]);

  useEffect(() => {
    if (status.state !== 'ready') {
      return;
    }
    const sessionID = activeRef.current;
    if (!sessionID) {
      return;
    }
    let alive = true;
    void window.worlder
      .assistantGetSession(sessionID)
      .then((snapshot) => {
        if (!alive || activeRef.current !== sessionID) {
          return;
        }
        setMessages(snapshot.messages);
        setPermissions(snapshot.permissions);
        setBusy(snapshot.busy);
        setActiveSession(snapshot.session);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [status.state]);

  const saveSettings = useCallback(async (input: AssistantSettingsUpdate) => {
    setSavingSettings(true);
    setError(null);
    try {
      const next = await window.worlder.assistantUpdateSettings(input);
      setSettings(next);
      const nextStatus = await window.worlder.assistantStatus();
      setStatus(nextStatus);
      if (nextStatus.state === 'ready') {
        await window.worlder.assistantModels();
      }
      const list = await window.worlder.assistantListSessions();
      setSessions(list);
    } catch (nextError) {
      setError(messageOf(nextError));
      throw nextError;
    } finally {
      setSavingSettings(false);
    }
  }, []);

  const restart = useCallback(async () => {
    setError(null);
    try {
      const next = await window.worlder.assistantRestart();
      setStatus(next);
      if (next.state === 'ready') {
        await window.worlder.assistantModels();
      }
      const list = await window.worlder.assistantListSessions();
      setSessions(list);
    } catch (nextError) {
      setError(messageOf(nextError));
    }
  }, []);

  const setDefaultModel = useCallback(async (model: AssistantModelRef | null) => {
    try {
      const next = await window.worlder.assistantDefaultModel(model);
      setSettings(next);
    } catch (nextError) {
      setError(messageOf(nextError));
    }
  }, []);

  const selectSession = useCallback((sessionID: string) => {
    setActiveSessionId(sessionID);
    setError(null);
  }, []);

  const newSession = useCallback(async () => {
    setError(null);
    setActiveSessionId(null);
    setActiveSession(null);
    setMessages([]);
    setPermissions([]);
    setBusy(false);
    setLoadingSession(false);
  }, []);

  const deleteSession = useCallback(async (sessionID: string) => {
    setError(null);
    try {
      await window.worlder.assistantDeleteSession(sessionID);
      const remaining = sessionsRef.current.filter((session) => session.id !== sessionID);
      setSessions(remaining);
      if (activeRef.current === sessionID) {
        setActiveSessionId(remaining[0]?.id ?? null);
      }
    } catch (nextError) {
      setError(messageOf(nextError));
    }
  }, []);

  const send = useCallback(async (text: string) => {
    const value = text.trim();
    if (!value || busyRef.current || sendingRef.current) {
      return false;
    }
    sendingRef.current = true;
    let sessionID = activeRef.current;
    try {
      if (!sessionID) {
        const model = selectedRef.current;
        if (!model) {
          setError('请先在设置中配置提供商和模型');
          return false;
        }
        const session = await window.worlder.assistantCreateSession(model);
        sessionID = session.id;
        setSessions((prev) => upsertSession(prev, session));
        setActiveSessionId(session.id);
        setActiveSession(session);
        setMessages([]);
        setPermissions([]);
      }
      setError(null);
      setBusy(true);
      await window.worlder.assistantPrompt(sessionID, value);
      return true;
    } catch (nextError) {
      setBusy(false);
      setError(messageOf(nextError));
      return false;
    } finally {
      sendingRef.current = false;
    }
  }, []);

  const stop = useCallback(async () => {
    const sessionID = activeRef.current;
    if (!sessionID) {
      return;
    }
    try {
      await window.worlder.assistantInterrupt(sessionID);
      setBusy(false);
    } catch (nextError) {
      setError(messageOf(nextError));
    }
  }, []);

  const switchModel = useCallback(async (model: AssistantModelRef) => {
    const previous = selectedRef.current;
    setSelectedModel(model);
    setError(null);
    try {
      if (activeRef.current) {
        await window.worlder.assistantSwitchModel(activeRef.current, model);
        setActiveSession((prev) => (prev ? { ...prev, model } : prev));
        setSessions((prev) =>
          prev.map((session) =>
            session.id === activeRef.current ? { ...session, model } : session
          )
        );
      }
      const next = await window.worlder.assistantDefaultModel(model);
      setSettings(next);
    } catch (nextError) {
      setSelectedModel(previous);
      setError(messageOf(nextError));
    }
  }, []);

  useEffect(() => {
    if (
      status.state !== 'ready' ||
      busy ||
      loadingSession ||
      !activeSessionId ||
      !activeSession ||
      models.length === 0
    ) {
      return;
    }
    const current = activeSession.model;
    if (current && models.some((model) => sameAssistantModel(model, current))) {
      return;
    }
    const fallback = firstMatchingModel(models, [
      settings?.defaultModel,
      selectedRef.current
    ]);
    if (!fallback) {
      return;
    }
    const key = `${activeSessionId}:${assistantModelKey(current)}:${assistantModelKey(fallback)}`;
    if (autoSwitchRef.current === key) {
      return;
    }
    autoSwitchRef.current = key;
    void window.worlder
      .assistantSwitchModel(activeSessionId, fallback)
      .then(() => {
        if (activeRef.current !== activeSessionId) {
          return;
        }
        setActiveSession((prev) => (prev ? { ...prev, model: fallback } : prev));
        setSessions((prev) =>
          prev.map((session) =>
            session.id === activeSessionId ? { ...session, model: fallback } : session
          )
        );
        setSelectedModel(fallback);
        setError(null);
      })
      .catch((nextError) => {
        if (activeRef.current === activeSessionId) {
          setError(messageOf(nextError));
        }
      })
      .finally(() => {
        if (autoSwitchRef.current === key) {
          autoSwitchRef.current = '';
        }
      });
  }, [
    activeSession,
    activeSessionId,
    busy,
    loadingSession,
    models,
    settings?.defaultModel,
    status.state
  ]);

  const revertTo = useCallback(async (messageID: string) => {
    const sessionID = activeRef.current;
    if (!sessionID) {
      return false;
    }
    setError(null);
    try {
      await window.worlder.assistantRevert(sessionID, messageID);
      setPermissions([]);
      setBusy(false);
      return true;
    } catch (nextError) {
      setError(messageOf(nextError));
      return false;
    }
  }, []);

  const replyPermission = useCallback(
    async (
      sessionID: string,
      requestID: string,
      decision: 'once' | 'always' | 'reject'
    ) => {
      try {
        await window.worlder.assistantPermissionReply(sessionID, requestID, decision);
        setPermissions((prev) => prev.filter((item) => item.id !== requestID));
      } catch (nextError) {
        setError(messageOf(nextError));
      }
    },
    []
  );

  const dismissError = useCallback(() => setError(null), []);

  const currentSession =
    sessions.find((session) => session.id === activeSessionId) ?? activeSession;

  const value = useMemo<AssistantContextValue>(
    () => ({
      settings,
      status,
      models,
      sessions,
      activeSessionId,
      activeSession: currentSession,
      selectedModel,
      messages,
      permissions,
      busy,
      loadingSession,
      savingSettings,
      error,
      initialized,
      saveSettings,
      setDefaultModel,
      refresh,
      restart,
      selectSession,
      newSession,
      deleteSession,
      send,
      stop,
      switchModel,
      revertTo,
      replyPermission,
      dismissError
    }),
    [
      settings,
      status,
      models,
      sessions,
      activeSessionId,
      currentSession,
      selectedModel,
      messages,
      permissions,
      busy,
      loadingSession,
      savingSettings,
      error,
      initialized,
      saveSettings,
      setDefaultModel,
      refresh,
      restart,
      selectSession,
      newSession,
      deleteSession,
      send,
      stop,
      switchModel,
      revertTo,
      replyPermission,
      dismissError
    ]
  );

  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}

export function useAssistant(): AssistantContextValue {
  const value = useContext(AssistantContext);
  if (!value) {
    throw new Error('useAssistant 必须在 AssistantProvider 内使用');
  }
  return value;
}