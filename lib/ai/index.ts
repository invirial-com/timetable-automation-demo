import { LLMDistributor } from './types';
import { anthropicDistributor } from './providers/anthropic';
import { openaiDistributor } from './providers/openai';
import { geminiDistributor } from './providers/gemini';

export function getDistributor(): LLMDistributor {
  const provider = (process.env.LLM_PROVIDER || 'anthropic').toLowerCase();

  switch (provider) {
    case 'openai':
      return openaiDistributor;
    case 'gemini':
      return geminiDistributor;
    case 'anthropic':
    default:
      return anthropicDistributor;
  }
}

export * from './types';
export { distribute } from './distribute';
