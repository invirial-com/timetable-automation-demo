export interface JiraWorklog {
  projectKey: string;
  projectName: string;
  hours: number;
}

export interface JiraClient {
  getWorklogs(email: string, month: string): Promise<JiraWorklog[]>;
}
