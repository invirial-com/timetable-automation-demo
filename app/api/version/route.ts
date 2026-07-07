import { NextResponse } from 'next/server';

export const APP_VERSION = '1.0.3';

// Public, unauthenticated endpoint — proxy.ts does not guard /api/version.
export function GET() {
  return NextResponse.json({ version: APP_VERSION });
}
