export interface JiraWorklog {
  projectKey: string;
  projectName: string;
  issueKey: string;
  issueSummary: string;
  issueUrl: string;
  hours: number;
}

export interface JiraClient {
  getWorklogs(email: string, month: string): Promise<JiraWorklog[]>;
}
