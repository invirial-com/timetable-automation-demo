import OpenAI from 'openai';
import { DistributionInput, DistributionOutput, LLMDistributor } from '../types';
import { createDistributionPrompt } from '../prompts';

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || '',
});

export const openaiDistributor: LLMDistributor = {
  async distribute(input: DistributionInput): Promise<DistributionOutput> {
    const prompt = createDistributionPrompt(input);

    const response = await client.chat.completions.create({
      model: 'gpt-4o',
      max_tokens: 500,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    });

    // Extract text from response
    const textContent = response.choices[0]?.message?.content;
    if (!textContent) {
      throw new Error('No text response from OpenAI');
    }

    // Parse JSON response
    const result = JSON.parse(textContent) as DistributionOutput;
    return result;
  },
};
