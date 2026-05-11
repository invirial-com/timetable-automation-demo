import { mockSheetsClient } from './mock';
import { realSheetsClient } from './client';

export const sheetsClient = process.env.MOCK_INTEGRATIONS === 'true' ? mockSheetsClient : realSheetsClient;

export type { ReportData, SheetsClient } from './types';
