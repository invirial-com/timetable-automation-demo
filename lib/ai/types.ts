export interface DistributionInput {
  activeCategories: string[]; // Non-Jira category names
  jiraCategories: Array<{ name: string; hours: number }>;
  totalMonthlyHours: number;
  gapHours: number; // totalMonthlyHours - sum(jiraHours)
}

export interface DistributionOutput {
  categories: Array<{ name: string; hours: number }>;
}

export interface LLMDistributor {
  distribute(input: DistributionInput): Promise<DistributionOutput>;
}
