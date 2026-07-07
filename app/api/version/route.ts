import { NextResponse } from 'next/server';

export const APP_VERSION = '1.1.0';

// Public, unauthenticated endpoint — proxy.ts does not guard /api/version.
export function GET() {
  return NextResponse.json({ version: APP_VERSION });
}
