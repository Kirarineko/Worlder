import { describe, expect, it } from 'vitest';
import {
  extractRemoteModelEfforts,
  parseAnthropicModelList,
  parseGeminiModelList,
  parseOpenAiModelList
} from '../src/main/assistant/catalog';

describe('assistant remote model catalog', () => {
  it('reads reasoning efforts from common response shapes', () => {
    expect(
      extractRemoteModelEfforts({
        reasoning: { supported_efforts: ['minimal', 'low', 'high'] }
      })
    ).toEqual(['minimal', 'low', 'high']);
    expect(
      extractRemoteModelEfforts({
        capabilities: { reasoning: { effort: ['low', 'medium'] } }
      })
    ).toEqual(['low', 'medium']);
    expect(
      extractRemoteModelEfforts({
        reasoning_options: [
          { type: 'budget_tokens', values: [1024] },
          { type: 'effort', values: ['low', 'max'] }
        ]
      })
    ).toEqual(['low', 'max']);
  });

  it('parses OpenAI-compatible model lists', () => {
    expect(
      parseOpenAiModelList({
        data: [
          {
            id: 'vendor/reasoner',
            name: 'Reasoner',
            reasoning: { supported_efforts: ['low', 'high'] }
          },
          { id: 'vendor/plain' },
          { id: 'vendor/reasoner', name: 'Reasoner' }
        ]
      })
    ).toEqual([
      {
        id: 'vendor/reasoner',
        name: 'Reasoner',
        efforts: ['low', 'high']
      },
      {
        id: 'vendor/plain',
        name: 'vendor/plain',
        efforts: []
      }
    ]);
  });

  it('parses Anthropic and Gemini model lists', () => {
    expect(
      parseAnthropicModelList({
        data: [
          {
            id: 'claude-sonnet',
            display_name: 'Claude Sonnet',
            capabilities: { reasoning: { effort: ['low', 'medium', 'high'] } }
          }
        ]
      })
    ).toEqual([
      {
        id: 'claude-sonnet',
        name: 'Claude Sonnet',
        efforts: ['low', 'medium', 'high']
      }
    ]);

    expect(
      parseGeminiModelList({
        models: [
          {
            name: 'models/gemini-flash',
            displayName: 'Gemini Flash',
            supportedGenerationMethods: ['generateContent'],
            thinking: { levels: ['minimal', 'high'] }
          },
          {
            name: 'models/text-embedding',
            displayName: 'Embedding',
            supportedGenerationMethods: ['embedContent']
          }
        ]
      })
    ).toEqual([
      {
        id: 'gemini-flash',
        name: 'Gemini Flash',
        efforts: ['minimal', 'high']
      }
    ]);
  });
});