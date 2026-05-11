import { SheetsClient, ReportData } from './types';

export const realSheetsClient: SheetsClient = {
  async createAndShare(data: ReportData): Promise<string> {
    // TODO: Implement real Google Sheets API integration
    // - Use OAuth token from session
    // - Create a new sheet in GOOGLE_DRIVE_EXPORT_FOLDER_ID
    // - Populate with report data
    // - Set sharing to private
    // - Return sheet URL

    throw new Error('Real Sheets integration not yet implemented. Use MOCK_INTEGRATIONS=true');
  },
};
