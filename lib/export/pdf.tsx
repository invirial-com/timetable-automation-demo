import { Document, Page, Text, View, Link, StyleSheet } from '@react-pdf/renderer';

export interface PdfCategoryRow {
  name: string;
  hours: number;
  source: 'team_default' | 'custom' | 'jira_project';
  jiraIssueKey?: string | null;
  jiraIssueSummary?: string | null;
  jiraIssueUrl?: string | null;
}

export interface ReportPdfData {
  teammateName: string;
  teamName: string;
  month: string;
  totalHours: number;
  status: 'To Do' | 'Done';
  categories: PdfCategoryRow[];
  generatedAt: Date;
  showSource?: boolean;
}

function formatMonth(month: string): string {
  return new Date(`${month}-15T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatGenerated(d: Date): string {
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 48,
    paddingHorizontal: 48,
    paddingBottom: 56,
    fontSize: 11,
    fontFamily: 'Helvetica',
    color: '#111827',
  },
  header: {
    marginBottom: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingBottom: 12,
  },
  title: {
    fontSize: 20,
    fontFamily: 'Helvetica-Bold',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 11,
    color: '#6B7280',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  metaLabel: {
    color: '#6B7280',
    fontSize: 10,
  },
  metaValue: {
    fontSize: 12,
    fontFamily: 'Helvetica-Bold',
  },
  badge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
  },
  badgeDone: {
    backgroundColor: '#ECFDF5',
    color: '#047857',
  },
  badgeTodo: {
    backgroundColor: '#FFFBEB',
    color: '#B45309',
  },
  table: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 4,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  tableRowTotal: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  colName: { flex: 1 },
  colSource: { width: 90, color: '#6B7280', fontSize: 9 },
  colHours: { width: 60, textAlign: 'right', fontFamily: 'Helvetica-Bold' },
  thText: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  detailsSection: {
    marginTop: 24,
  },
  detailsTitle: {
    fontSize: 12,
    fontFamily: 'Helvetica-Bold',
    marginBottom: 8,
    color: '#111827',
  },
  detailsGroup: {
    marginBottom: 12,
  },
  detailsGroupHeader: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  detailsGroupName: {
    flex: 1,
    fontFamily: 'Helvetica-Bold',
    fontSize: 10,
  },
  detailsGroupHours: {
    width: 60,
    textAlign: 'right',
    fontFamily: 'Helvetica-Bold',
    fontSize: 10,
  },
  detailsRow: {
    flexDirection: 'row',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  detailsIssueKey: {
    width: 80,
    fontFamily: 'Helvetica-Bold',
    fontSize: 9,
    color: '#6B7280',
  },
  detailsIssueKeyLink: {
    width: 80,
    fontFamily: 'Helvetica-Bold',
    fontSize: 9,
    color: '#2563EB',
    textDecoration: 'underline',
  },
  detailsIssueSummary: {
    flex: 1,
    fontSize: 10,
    color: '#374151',
  },
  detailsIssueHours: {
    width: 60,
    textAlign: 'right',
    fontFamily: 'Helvetica',
    fontSize: 10,
  },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 48,
    right: 48,
    fontSize: 9,
    color: '#9CA3AF',
    textAlign: 'center',
  },
});

function sourceLabel(source: PdfCategoryRow['source']): string {
  if (source === 'jira_project') return 'Jira';
  if (source === 'custom') return 'Custom';
  return 'Team default';
}

type RenderRow =
  | { kind: 'jira_group'; name: string; hours: number; issueCount: number }
  | { kind: 'category'; name: string; hours: number; source: 'team_default' | 'custom' };

function buildRenderRows(categories: PdfCategoryRow[]): RenderRow[] {
  const jira = categories.filter(c => c.source === 'jira_project');
  const others = categories.filter(c => c.source !== 'jira_project');

  const byCode = new Map<string, { hours: number; count: number }>();
  for (const issue of jira) {
    const entry = byCode.get(issue.name) ?? { hours: 0, count: 0 };
    entry.hours += issue.hours;
    entry.count += 1;
    byCode.set(issue.name, entry);
  }

  const jiraGroups: RenderRow[] = Array.from(byCode.entries())
    .map(([name, { hours, count }]) => ({
      kind: 'jira_group' as const,
      name,
      hours: Math.round(hours * 100) / 100,
      issueCount: count,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const otherRows: RenderRow[] = others
    .map(c => ({
      kind: 'category' as const,
      name: c.name,
      hours: c.hours,
      source: c.source as 'team_default' | 'custom',
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

  return [...jiraGroups, ...otherRows];
}

interface JiraDetailGroup {
  code: string;
  totalHours: number;
  issues: {
    key: string | null;
    summary: string | null;
    url: string | null;
    hours: number;
  }[];
}

function buildJiraDetails(categories: PdfCategoryRow[]): JiraDetailGroup[] {
  const jira = categories.filter(c => c.source === 'jira_project');
  const byCode = new Map<string, JiraDetailGroup>();
  for (const issue of jira) {
    const group = byCode.get(issue.name) ?? { code: issue.name, totalHours: 0, issues: [] };
    group.totalHours += issue.hours;
    group.issues.push({
      key: issue.jiraIssueKey ?? null,
      summary: issue.jiraIssueSummary ?? null,
      url: issue.jiraIssueUrl ?? null,
      hours: issue.hours,
    });
    byCode.set(issue.name, group);
  }
  return Array.from(byCode.values())
    .map(g => ({
      ...g,
      totalHours: Math.round(g.totalHours * 100) / 100,
      issues: g.issues.sort((a, b) =>
        (a.key ?? '').localeCompare(b.key ?? '', undefined, { numeric: true })
      ),
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

export function ReportPdfDocument({ data }: { data: ReportPdfData }) {
  const rows = buildRenderRows(data.categories);
  const jiraDetails = buildJiraDetails(data.categories);
  const total = Math.round(data.categories.reduce((s, r) => s + r.hours, 0) * 100) / 100;
  const showSource = data.showSource ?? false;

  return (
    <Document
      title={`${data.teammateName} — ${formatMonth(data.month)} timesheet`}
      author="TimeTable"
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>{data.teammateName}</Text>
          <Text style={styles.subtitle}>
            {data.teamName} · {formatMonth(data.month)}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <View>
            <Text style={styles.metaLabel}>Monthly hours</Text>
            <Text style={styles.metaValue}>{data.totalHours} hrs</Text>
          </View>
          <View>
            <Text style={styles.metaLabel}>Status</Text>
            <Text
              style={[
                styles.badge,
                data.status === 'Done' ? styles.badgeDone : styles.badgeTodo,
              ]}
            >
              {data.status}
            </Text>
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.thText, styles.colName]}>Category</Text>
            {showSource && <Text style={[styles.thText, styles.colSource]}>Source</Text>}
            <Text style={[styles.thText, styles.colHours]}>Hours</Text>
          </View>

          {rows.length === 0 ? (
            <View style={styles.tableRow}>
              <Text style={{ flex: 1, color: '#9CA3AF' }}>No active categories.</Text>
            </View>
          ) : (
            rows.map((row, i) => {
              const isLast = i === rows.length - 1;
              if (row.kind === 'jira_group') {
                const label =
                  row.issueCount === 1
                    ? `${row.name} (1 issue)`
                    : `${row.name} (${row.issueCount} issues)`;
                return (
                  <View
                    key={`jira-${row.name}`}
                    style={[styles.tableRow, isLast ? { borderBottomWidth: 0 } : {}]}
                  >
                    <Text style={styles.colName}>{label}</Text>
                    {showSource && (
                      <Text style={styles.colSource}>{sourceLabel('jira_project')}</Text>
                    )}
                    <Text style={styles.colHours}>{row.hours.toFixed(2)}</Text>
                  </View>
                );
              }
              return (
                <View
                  key={`cat-${row.name}-${i}`}
                  style={[styles.tableRow, isLast ? { borderBottomWidth: 0 } : {}]}
                >
                  <Text style={styles.colName}>{row.name}</Text>
                  {showSource && (
                    <Text style={styles.colSource}>{sourceLabel(row.source)}</Text>
                  )}
                  <Text style={styles.colHours}>{row.hours.toFixed(2)}</Text>
                </View>
              );
            })
          )}

          <View style={[styles.tableRowTotal, { borderTopWidth: 1, borderTopColor: '#E5E7EB' }]}>
            <Text style={[styles.colName, { fontFamily: 'Helvetica-Bold' }]}>Total</Text>
            {showSource && <Text style={styles.colSource}> </Text>}
            <Text style={styles.colHours}>{total.toFixed(2)}</Text>
          </View>
        </View>

        {jiraDetails.length > 0 && (
          <View style={styles.detailsSection}>
            <Text style={styles.detailsTitle}>Jira details</Text>
            {jiraDetails.map(group => (
              <View key={`details-${group.code}`} style={styles.detailsGroup} wrap={false}>
                <View style={styles.detailsGroupHeader}>
                  <Text style={styles.detailsGroupName}>{group.code}</Text>
                  <Text style={styles.detailsGroupHours}>{group.totalHours.toFixed(2)}</Text>
                </View>
                {group.issues.map((issue, idx) => (
                  <View
                    key={`details-${group.code}-${issue.key ?? idx}`}
                    style={[
                      styles.detailsRow,
                      idx === group.issues.length - 1 ? { borderBottomWidth: 0 } : {},
                    ]}
                  >
                    {issue.url && issue.key ? (
                      <Link src={issue.url} style={styles.detailsIssueKeyLink}>
                        {issue.key}
                      </Link>
                    ) : (
                      <Text style={styles.detailsIssueKey}>{issue.key ?? '—'}</Text>
                    )}
                    <Text style={styles.detailsIssueSummary}>{issue.summary ?? ''}</Text>
                    <Text style={styles.detailsIssueHours}>{issue.hours.toFixed(2)}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        )}

        {/* Footer hidden for now — may restore later
        <Text style={styles.footer} fixed>
          Generated by TimeTable · {formatGenerated(data.generatedAt)}
        </Text>
        */}
      </Page>
    </Document>
  );
}
