import { NextResponse } from 'next/server';
import { requireApiAuth } from '@/lib/auth/guard';

export const runtime = 'nodejs';

const BACKEND = (process.env.BACKEND_BASE_URL || 'http://127.0.0.1:3100').replace(/\/$/, '');

async function media(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.res;
  const { path } = await ctx.params;
  const target = `${BACKEND}/static/edu/${path.map(encodeURIComponent).join('/')}`;
  const headers: Record<string, string> = {};
  const range = req.headers.get('range');
  if (range) headers.Range = range;
  try {
    const res = await fetch(target, { headers, cache: 'no-store' as any });
    const out = new Headers();
    ['content-type', 'content-length', 'content-range', 'accept-ranges'].forEach(k => {
      const v = res.headers.get(k);
      if (v) out.set(k, v);
    });
    const buf = await res.arrayBuffer();
    return new NextResponse(buf, { status: res.status, headers: out });
  } catch {
    return NextResponse.json({ error: '媒体文件不可用' }, { status: 502 });
  }
}

export const GET = media;
export const HEAD = media;
