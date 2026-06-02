import { JiraClient, JiraWorklog } from './types';

interface JiraUser {
  accountId: string;
  emailAddress?: string;
  displayName: string;
}

interface JiraIssueSearchResponse {
  issues: Array<{
    key: string;
    fields: {
      summary: string;
      project: { key: string; name: string };
    };
  }>;
  nextPageToken?: string;
  isLast?: boolean;
}

interface JiraIssueWorklogResponse {
  worklogs: Array<{
    author: { accountId: string };
    started: string;
    timeSpentSeconds: number;
  }>;
  startAt: number;
  maxResults: number;
  total: number;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

function authHeader(): string {
  const email = requireEnv('JIRA_SERVICE_EMAIL');
  const token = requireEnv('JIRA_API_TOKEN');
  return 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64');
}

async function jiraFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const base = requireEnv('JIRA_BASE_URL').replace(/\/$/, '');
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      Authorization: authHeader(),
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Jira ${init.method ?? 'GET'} ${path} failed: ${res.status} ${body.slice(0, 300)}`);
  }
  return res;
}

async function resolveAccountId(email: string): Promise<string | null> {
  const res = await jiraFetch(`/rest/api/3/user/search?query=${encodeURIComponent(email)}`);
  const users: JiraUser[] = await res.json();
  const match = users.find((u) => u.emailAddress?.toLowerCase() === email.toLowerCase());
  return match?.accountId ?? users[0]?.accountId ?? null;
}

function monthRange(month: string): { start: string; endExclusive: string; endInclusive: string } {
  const [year, monthNum] = month.split('-').map(Number);
  const start = new Date(Date.UTC(year, monthNum - 1, 1));
  const endExclusive = new Date(Date.UTC(year, monthNum, 1));
  const endInclusive = new Date(endExclusive.getTime() - 24 * 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { start: fmt(start), endExclusive: fmt(endExclusive), endInclusive: fmt(endInclusive) };
}

interface JiraIssueSummary {
  key: string;
  summary: string;
  projectKey: string;
  projectName: string;
}

async function searchIssuesWithWorklog(accountId: string, month: string): Promise<JiraIssueSummary[]> {
  const { start, endInclusive } = monthRange(month);
  const jql = `worklogAuthor = "${accountId}" AND worklogDate >= "${start}" AND worklogDate <= "${endInclusive}"`;
  const issues: JiraIssueSummary[] = [];
  let nextPageToken: string | undefined;
  do {
    const body: Record<string, unknown> = {
      jql,
      fields: ['project', 'summary'],
      maxResults: 100,
    };
    if (nextPageToken) body.nextPageToken = nextPageToken;
    const res = await jiraFetch('/rest/api/3/search/jql', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const data: JiraIssueSearchResponse = await res.json();
    for (const issue of data.issues) {
      issues.push({
        key: issue.key,
        summary: issue.fields.summary,
        projectKey: issue.fields.project.key,
        projectName: issue.fields.project.name,
      });
    }
    nextPageToken = data.isLast ? undefined : data.nextPageToken;
  } while (nextPageToken);
  return issues;
}

async function sumIssueSecondsForAuthor(issueKey: string, accountId: string, month: string): Promise<number> {
  const { start, endExclusive } = monthRange(month);
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${endExclusive}T00:00:00Z`);
  let total = 0;
  let startAt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const res = await jiraFetch(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/worklog?startAt=${startAt}&maxResults=100`);
    const data: JiraIssueWorklogResponse = await res.json();
    for (const wl of data.worklogs) {
      if (wl.author.accountId !== accountId) continue;
      const t = Date.parse(wl.started);
      if (Number.isNaN(t)) continue;
      if (t < startMs || t >= endMs) continue;
      total += wl.timeSpentSeconds;
    }
    startAt += data.worklogs.length;
    if (startAt >= data.total || data.worklogs.length === 0) break;
  }
  return total;
}

export const realJiraClient: JiraClient = {
  async getWorklogs(email: string, month: string): Promise<JiraWorklog[]> {
    const accountId = await resolveAccountId(email);
    if (!accountId) return [];

    const issues = await searchIssuesWithWorklog(accountId, month);
    if (issues.length === 0) return [];

    const base = requireEnv('JIRA_BASE_URL').replace(/\/$/, '');
    const worklogs: JiraWorklog[] = [];
    for (const issue of issues) {
      const seconds = await sumIssueSecondsForAuthor(issue.key, accountId, month);
      const hours = Math.round((seconds / 3600) * 100) / 100;
      if (hours <= 0) continue;
      worklogs.push({
        projectKey: issue.projectKey,
        projectName: issue.projectName,
        issueKey: issue.key,
        issueSummary: issue.summary,
        issueUrl: `${base}/browse/${issue.key}`,
        hours,
      });
    }

    worklogs.sort((a, b) => {
      if (a.projectKey !== b.projectKey) return a.projectKey.localeCompare(b.projectKey);
      return a.issueKey.localeCompare(b.issueKey, undefined, { numeric: true });
    });
    return worklogs;
  },
};
