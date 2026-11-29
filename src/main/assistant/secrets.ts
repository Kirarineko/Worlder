import { safeStorage } from 'electron';

let encryptionProbe: boolean | null = null;

function encryptionAvailable(): boolean {
  if (encryptionProbe !== null) {
    return encryptionProbe;
  }
  try {
    encryptionProbe = Boolean(safeStorage?.isEncryptionAvailable());
  } catch {
    encryptionProbe = false;
  }
  return encryptionProbe;
}

export function assistantKeyStorage(): 'os' | 'plain' {
  return encryptionAvailable() ? 'os' : 'plain';
}

export function encodeAssistantKey(key: string): {
  apiKey: string;
  apiKeyEncrypted: boolean;
} {
  if (!key) {
    return { apiKey: '', apiKeyEncrypted: false };
  }
  if (encryptionAvailable()) {
    return {
      apiKey: safeStorage.encryptString(key).toString('base64'),
      apiKeyEncrypted: true
    };
  }
  return { apiKey: key, apiKeyEncrypted: false };
}

export function decodeAssistantKey(value: {
  apiKey: string;
  apiKeyEncrypted: boolean;
}): string {
  if (!value.apiKey) {
    return '';
  }
  if (!value.apiKeyEncrypted) {
    return value.apiKey;
  }
  if (!encryptionAvailable()) {
    return '';
  }
  try {
    return safeStorage.decryptString(Buffer.from(value.apiKey, 'base64'));
  } catch {
    return '';
  }
}