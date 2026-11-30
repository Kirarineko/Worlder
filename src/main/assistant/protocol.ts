import type {
  AssistantAccessMode,
  AssistantAttachment,
  AssistantEvent,
  AssistantModelRef,
  AssistantQuestionAnswer
} from '../../shared/assistant';

export interface HostInitPayload {
  worldRoot: string;
  databasePath: string;
  config: Record<string, unknown>;
  defaultModel: AssistantModelRef | null;
  providerIDs: string[];
  allowedModels: Array<{ providerID: string; modelID: string }>;
  accessMode: AssistantAccessMode;
}

export type HostRequestInput =
  | { type: 'init'; payload: HostInitPayload }
  | { type: 'listSessions' }
  | { type: 'setAccessMode'; mode: AssistantAccessMode }
  | { type: 'models'; model: AssistantModelRef | null }
  | { type: 'agents' }
  | { type: 'skills' }
  | {
      type: 'createSession';
      model: AssistantModelRef | null;
      agent?: string | null;
    }
  | { type: 'getSession'; sessionID: string }
  | { type: 'deleteSession'; sessionID: string }
  | { type: 'renameSession'; sessionID: string; title: string }
  | { type: 'forkSession'; sessionID: string }
  | { type: 'pinSession'; sessionID: string; pinned: boolean }
  | { type: 'switchAgent'; sessionID: string; agent: string }
  | {
      type: 'prompt';
      sessionID: string;
      text: string;
      files?: AssistantAttachment[];
      skills?: string[];
    }
  | { type: 'interrupt'; sessionID: string }
  | { type: 'compact'; sessionID: string }
  | { type: 'switchModel'; sessionID: string; model: AssistantModelRef }
  | { type: 'revert'; sessionID: string; messageID: string }
  | {
      type: 'replyPermission';
      sessionID: string;
      requestID: string;
      decision: 'once' | 'always' | 'reject';
    }
  | {
      type: 'replyQuestion';
      sessionID: string;
      questionID: string;
      answer: AssistantQuestionAnswer;
    }
  | { type: 'cancelQuestion'; sessionID: string; questionID: string }
  | { type: 'shutdown' };

export type HostRequest = HostRequestInput & { id: string };

export type HostResponse =
  | { kind: 'response'; id: string; ok: true; result: unknown }
  | { kind: 'response'; id: string; ok: false; error: string };

export interface HostEventEnvelope {
  kind: 'event';
  event: AssistantEvent;
}

export type HostMessage = HostResponse | HostEventEnvelope;