import { createAdvisor } from './advisor-factory.js';
import { OllamaAdvisor } from './ollama-advisor.js';
import { RuleBasedAdvisor } from './stub-ai-advisor.js';

describe('advisor strategy selection', () => {
  it('uses the rule-based calculation when no model is configured', () => {
    expect(createAdvisor({})).toBeInstanceOf(RuleBasedAdvisor);
  });
  it('constructs the real Ollama adapter when selected', () => {
    expect(createAdvisor({ AI_ADVISOR_MODE: 'ollama', OLLAMA_MODEL: 'test-model' })).toBeInstanceOf(OllamaAdvisor);
  });
  it('rejects missing model configuration', () => {
    expect(() => createAdvisor({ AI_ADVISOR_MODE: 'ollama' })).toThrow('OLLAMA_MODEL');
  });
  it('rejects misspelled modes instead of silently falling back', () => {
    expect(() => createAdvisor({ AI_ADVISOR_MODE: 'olama' })).toThrow();
  });
});
