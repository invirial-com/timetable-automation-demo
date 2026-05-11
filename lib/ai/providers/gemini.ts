import { GoogleGenerativeAI } from '@google/generative-ai';
import { DistributionInput, DistributionOutput, LLMDistributor } from '../types';
import { createDistributionPrompt } from '../prompts';

const client = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

export const geminiDistributor: LLMDistributor = {
  async distribute(input: DistributionInput): Promise<DistributionOutput> {
    const prompt = createDistributionPrompt(input);
    const model = client.getGenerativeModel({
      model: 'gemini-2.0-flash',
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    });

    const response = await model.generateContent(prompt);
    const textContent = response.response.text();

    if (!textContent) {
      throw new Error('No text response from Gemini');
    }

    // Parse JSON response
    const jsonMatch = textContent.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error(`Invalid JSON in response: ${textContent}`);
    }

    const result = JSON.parse(jsonMatch[0]) as DistributionOutput;
    return result;
  },
};
