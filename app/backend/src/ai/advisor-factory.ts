import type { AiAdvisor } from './ai-advisor.js';
import { OllamaAdvisor } from './ollama-advisor.js';
import { RuleBasedAdvisor, UnavailableAiAdvisor } from './stub-ai-advisor.js';

// Strategy implementations are selected explicitly. Provider errors never become fake AI answers.
export function createAdvisor(env: NodeJS.ProcessEnv = process.env): AiAdvisor {
  switch (env.AI_ADVISOR_MODE ?? 'rules') {
    case 'ollama':
      return new OllamaAdvisor(env.OLLAMA_URL ?? 'http://127.0.0.1:11434', env.OLLAMA_MODEL ?? '');
    case 'unavailable':
      return new UnavailableAiAdvisor();
    case 'stub':
    case 'rules':
      return new RuleBasedAdvisor();
    default:
      throw new Error('Unknown AI_ADVISOR_MODE');
  }
}
