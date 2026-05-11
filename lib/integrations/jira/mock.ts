import { JiraWorklog } from './types';

export const mockJiraClient = {
  async getWorklogs(email: string, month: string): Promise<JiraWorklog[]> {
    // Parse month (YYYY-MM)
    const [year, monthNum] = month.split('-').map(Number);

    // Mock data: return some sample projects with hours
    // Can be customized per email for testing different scenarios
    if (email === 'alice@example.com') {
      return [
        {
          projectKey: 'COST',
          projectName: 'Cost Control',
          hours: 80.5,
        },
        {
          projectKey: 'INV',
          projectName: 'Investigation',
          hours: 44.3,
        },
      ];
    }

    if (email === 'bob@example.com') {
      // Return zero hours to test manual distribution
      return [];
    }

    // Default: return some hours
    return [
      {
        projectKey: 'PROJ',
        projectName: 'Main Project',
        hours: 60,
      },
    ];
  },
};
