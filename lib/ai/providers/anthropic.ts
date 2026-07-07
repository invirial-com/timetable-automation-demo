import { Anthropic } from '@anthropic-ai/sdk';
import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import { DistributionInput, DistributionOutput, LLMDistributor } from '../types';
import { createDistributionPrompt } from '../prompts';

// Lazily construct the client so importing this module doesn't touch the API
// key — Next.js imports route modules at build time, where no env is present.
let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' });
  return client;
}

const submitTool: Tool = {
  name: 'submit_distribution',
  description:
    'Submit the final hour distribution across the active non-Jira categories. The sum of hours must equal the gap hours exactly, with one-decimal-place values.',
  input_schema: {
    type: 'object',
    properties: {
      categories: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Category name, matching one of the target categories exactly.' },
            hours: { type: 'number', description: 'Hours assigned to this category, one decimal place, >= 0.' },
          },
          required: ['name', 'hours'],
        },
      },
    },
    required: ['categories'],
  },
};

export const anthropicDistributor: LLMDistributor = {
  async distribute(input: DistributionInput): Promise<DistributionOutput> {
    const prompt = createDistributionPrompt(input);

    const message = await getClient().messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      temperature: 0,
      tools: [submitTool],
      tool_choice: { type: 'tool', name: 'submit_distribution' },
      messages: [{ role: 'user', content: prompt }],
    });

    const toolUse = message.content.find(block => block.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use' || toolUse.name !== 'submit_distribution') {
      throw new Error('Claude did not invoke submit_distribution tool');
    }

    return toolUse.input as DistributionOutput;
  },
};
