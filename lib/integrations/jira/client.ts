import { JiraClient, JiraWorklog } from './types';

export const realJiraClient: JiraClient = {
  async getWorklogs(email: string, month: string): Promise<JiraWorklog[]> {
    // TODO: Implement real Jira Cloud API integration
    // - Use JIRA_BASE_URL, JIRA_SERVICE_EMAIL, JIRA_API_TOKEN from env
    // - Query worklog entries for the given email and month
    // - Return grouped by project

    throw new Error('Real Jira integration not yet implemented. Use MOCK_INTEGRATIONS=true');
  },
};
