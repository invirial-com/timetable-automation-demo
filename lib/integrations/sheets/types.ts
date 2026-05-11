export interface ReportData {
  teammateName: string;
  teamName: string;
  month: string;
  totalHours: number;
  categories: Array<{
    name: string;
    hours: number;
  }>;
}

export interface SheetsClient {
  createAndShare(data: ReportData): Promise<string>; // Returns sheet URL
}
