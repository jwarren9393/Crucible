import { describe, expect, it } from 'vitest';
import {
  CONTEXT_ALL,
  applyContextFilter,
  filterModels,
  parseModelInfo,
} from './nanogptModels';

describe('parseModelInfo', () => {
  it('parses detailed catalog rows', () => {
    const model = parseModelInfo({
      id: 'openai/gpt-test',
      name: 'GPT Test 70B',
      owned_by: 'openai',
      description: 'A test model',
      context_length: 128000,
      max_output_tokens: 8192,
      category: 'chat',
      subscription: { included: true },
      capabilities: { vision: true, reasoning: false },
      pricing: { prompt: 0.5, completion: 1.5 },
    });
    expect(model).toMatchObject({
      id: 'openai/gpt-test',
      name: 'GPT Test 70B',
      ownedBy: 'openai',
      contextLength: 128000,
      maxOutputTokens: 8192,
      subscriptionIncluded: true,
      parameterSizeLabel: '70B',
    });
    expect(model?.capabilities.vision).toBe(true);
  });

  it('marks auto models under Auto provider', () => {
    const model = parseModelInfo({
      id: 'auto-model',
      owned_by: 'other',
    });
    expect(model?.ownedBy).toBe('Auto');
  });
});

describe('filterModels', () => {
  const models = [
    parseModelInfo({
      id: 'a/alpha',
      name: 'Alpha',
      owned_by: 'alpha-labs',
      description: 'clean chat',
      context_length: 8000,
    })!,
    parseModelInfo({
      id: 'b/beta-uncensored',
      name: 'Beta',
      owned_by: 'beta-co',
      description: 'abliterated instruct',
      context_length: 128000,
      subscription: { included: true },
    })!,
  ];

  it('filters live by query across id/name/provider', () => {
    expect(filterModels(models, { query: 'alpha-labs' }).map((m) => m.id)).toEqual([
      'a/alpha',
    ]);
    expect(filterModels(models, { query: 'beta' }).map((m) => m.id)).toEqual([
      'b/beta-uncensored',
    ]);
  });

  it('filters uncensored and subscription flags', () => {
    expect(
      filterModels(models, { uncensoredOnly: true }).map((m) => m.id),
    ).toEqual(['b/beta-uncensored']);
    expect(
      filterModels(models, { subscriptionOnly: true }).map((m) => m.id),
    ).toEqual(['b/beta-uncensored']);
  });

  it('applies min context filter', () => {
    expect(applyContextFilter(models, CONTEXT_ALL)).toHaveLength(2);
    expect(applyContextFilter(models, '64k').map((m) => m.id)).toEqual([
      'b/beta-uncensored',
    ]);
  });
});
