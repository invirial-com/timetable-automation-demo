import { mockJiraClient } from './mock';
import { realJiraClient } from './client';

export const jiraClient = process.env.MOCK_INTEGRATIONS === 'true' ? mockJiraClient : realJiraClient;

export type { JiraWorklog, JiraClient } from './types';
