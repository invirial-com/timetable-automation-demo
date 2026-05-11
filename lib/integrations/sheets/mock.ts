import { SheetsClient, ReportData } from './types';

export const mockSheetsClient: SheetsClient = {
  async createAndShare(data: ReportData): Promise<string> {
    // Return a fake Google Sheets URL
    // In production, this would create a real sheet, populate it, and return the URL
    const mockSheetId = `mock-${Date.now()}`;
    return `https://docs.google.com/spreadsheets/d/${mockSheetId}/edit`;
  },
};
