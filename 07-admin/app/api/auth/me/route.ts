import { NextResponse } from 'next/server';
import { requireApiAuth } from '@/lib/auth/guard';

export const runtime = 'nodejs';

export async function GET() {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.res;
  return NextResponse.json({ user: auth.user }, { headers: { 'Cache-Control': 'no-store' } });
}
