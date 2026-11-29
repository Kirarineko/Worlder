import type {
  AssistantEvent,
  AssistantModelRef
} from '../../shared/assistant';

export interface HostInitPayload {
  worldRoot: string;
  databasePath: string;
  config: Record<string, unknown>;
  defaultModel: AssistantModelRef | null;
  providerIDs: string[];
  allowedModels: Array<{ providerID: string; modelID: string }>;
}

export type HostRequestInput =
  | { type: 'init'; payload: HostInitPayload }
  | { type: 'listSessions' }
  | { type: 'models'; model: AssistantModelRef | null }
  | { type: 'createSession'; model: AssistantModelRef | null }
  | { type: 'getSession'; sessionID: string }
  | { type: 'deleteSession'; sessionID: string }
  | { type: 'prompt'; sessionID: string; text: string }
  | { type: 'interrupt'; sessionID: string }
  | { type: 'switchModel'; sessionID: string; model: AssistantModelRef }
  | { type: 'revert'; sessionID: string; messageID: string }
  | {
      type: 'replyPermission';
      sessionID: string;
      requestID: string;
      decision: 'once' | 'always' | 'reject';
    }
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