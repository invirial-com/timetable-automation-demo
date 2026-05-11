import { Anthropic } from '@anthropic-ai/sdk';
import { DistributionInput, DistributionOutput, LLMDistributor } from '../types';
import { createDistributionPrompt } from '../prompts';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || '',
});

export const anthropicDistributor: LLMDistributor = {
  async distribute(input: DistributionInput): Promise<DistributionOutput> {
    const prompt = createDistributionPrompt(input);

    const message = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 500,
      temperature: 0,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    });

    // Extract text from response
    const textContent = message.content.find(block => block.type === 'text');
    if (!textContent || textContent.type !== 'text') {
      throw new Error('No text response from Claude');
    }

    // Parse JSON response
    const jsonMatch = textContent.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error(`Invalid JSON in response: ${textContent.text}`);
    }

    const result = JSON.parse(jsonMatch[0]) as DistributionOutput;
    return result;
  },
};
