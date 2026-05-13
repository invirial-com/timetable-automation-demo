import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';

export interface PdfCategoryRow {
  name: string;
  hours: number;
  source: 'team_default' | 'custom' | 'jira_project';
  jiraIssueKey?: string | null;
  jiraIssueSummary?: string | null;
}

export interface ReportPdfData {
  teammateName: string;
  teamName: string;
  month: string;
  totalHours: number;
  status: 'To Do' | 'Done';
  categories: PdfCategoryRow[];
  generatedAt: Date;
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

export function ReportPdfDocument({ data }: { data: ReportPdfData }) {
  const activeRows = data.categories;
  const total = Math.round(activeRows.reduce((s, r) => s + r.hours, 0) * 10) / 10;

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
            <Text style={[styles.thText, styles.colSource]}>Source</Text>
            <Text style={[styles.thText, styles.colHours]}>Hours</Text>
          </View>

          {activeRows.length === 0 ? (
            <View style={styles.tableRow}>
              <Text style={{ flex: 1, color: '#9CA3AF' }}>No active categories.</Text>
            </View>
          ) : (
            activeRows.map((row, i) => {
              const label =
                row.source === 'jira_project' && row.jiraIssueKey
                  ? `[${row.name}] ${row.jiraIssueKey}${row.jiraIssueSummary ? ` ${row.jiraIssueSummary}` : ''}`
                  : row.name;
              return (
                <View
                  key={`${row.name}-${row.jiraIssueKey ?? ''}-${i}`}
                  style={[
                    styles.tableRow,
                    i === activeRows.length - 1 ? { borderBottomWidth: 0 } : {},
                  ]}
                >
                  <Text style={styles.colName}>{label}</Text>
                  <Text style={styles.colSource}>{sourceLabel(row.source)}</Text>
                  <Text style={styles.colHours}>{row.hours.toFixed(1)}</Text>
                </View>
              );
            })
          )}

          <View style={[styles.tableRowTotal, { borderTopWidth: 1, borderTopColor: '#E5E7EB' }]}>
            <Text style={[styles.colName, { fontFamily: 'Helvetica-Bold' }]}>Total</Text>
            <Text style={styles.colSource}> </Text>
            <Text style={styles.colHours}>{total.toFixed(1)}</Text>
          </View>
        </View>

        <Text style={styles.footer} fixed>
          Generated by TimeTable · {formatGenerated(data.generatedAt)}
        </Text>
      </Page>
    </Document>
  );
}
