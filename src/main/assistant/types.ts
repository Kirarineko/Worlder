import type {
  AssistantAccessMode,
  AssistantModelEntry,
  AssistantModelRef,
  AssistantProviderKind,
  AssistantProviderProtocol
} from '../../shared/assistant';

export interface StoredAssistantProvider {
  id: string;
  kind: AssistantProviderKind;
  protocol: AssistantProviderProtocol;
  name: string;
  baseUrl: string;
  models: AssistantModelEntry[];
  apiKey: string;
  apiKeyEncrypted: boolean;
}

export interface StoredAssistantSettings {
  providers: StoredAssistantProvider[];
  defaultModel: AssistantModelRef | null;
  accessMode: AssistantAccessMode;
}

export interface AssistantRuntimeProvider extends StoredAssistantProvider {
  resolvedApiKey: string;
}

export interface AssistantRuntimeSettings {
  providers: AssistantRuntimeProvider[];
  defaultModel: AssistantModelRef | null;
  accessMode: AssistantAccessMode;
}