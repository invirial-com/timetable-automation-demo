import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { DistributionInput, DistributionOutput, LLMDistributor } from '../types';
import { createDistributionPrompt } from '../prompts';

const client = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

export const geminiDistributor: LLMDistributor = {
  async distribute(input: DistributionInput): Promise<DistributionOutput> {
    const prompt = createDistributionPrompt(input);
    const model = client.getGenerativeModel({
      model: 'gemini-2.5-flash',
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: SchemaType.OBJECT,
          properties: {
            categories: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                properties: {
                  name: { type: SchemaType.STRING },
                  hours: { type: SchemaType.NUMBER },
                },
                required: ['name', 'hours'],
              },
            },
          },
          required: ['categories'],
        },
      },
    });

    const response = await model.generateContent(prompt);
    const textContent = response.response.text();
    if (!textContent) throw new Error('No response from Gemini');

    return JSON.parse(textContent) as DistributionOutput;
  },
};
