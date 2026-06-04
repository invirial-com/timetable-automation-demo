import { DistributionInput } from './types';

export function createDistributionPrompt(input: DistributionInput): string {
  const jiraHours = input.jiraCategories.reduce((sum, cat) => sum + cat.hours, 0);

  return `You are a timesheet distribution assistant. Your task is to distribute work hours across categories based on typical patterns for an agency context.

Context:
- Total monthly working hours: ${input.totalMonthlyHours}h
- Jira-logged hours (already assigned): ${jiraHours}h
- Remaining hours to distribute: ${input.gapHours}h
- Target categories (non-Jira): ${input.activeCategories.join(', ')}

Jira projects already logged:
${input.jiraCategories.map(cat => `- ${cat.name}: ${cat.hours}h`).join('\n')}

Your task:
1. Distribute the remaining ${input.gapHours}h across the target categories. High randomness.
2. Use realistic ratios for an agency context (communication, education, investigation, research, etc.).
3. Every target category must receive at least 0.5h — never assign zero to a target category.
4. All values must be decimals with exactly one decimal place and the decimal part should always be 0 or 5 (e.g., 6.0, 7.5, 12.5).
5. The sum of distributed hours must equal exactly ${input.gapHours}h.
6. DO NOT modify the Jira project hours — only distribute across target categories.

Return ONLY a valid JSON object with this exact structure:
{
  "categories": [
    {"name": "Communication", "hours": 15.5},
    {"name": "Education", "hours": 20.0},
    {"name": "Investigation", "hours": 29.5}
  ]
}

Do not include any explanation, markdown, or extra text. Just the JSON object.`;
}
