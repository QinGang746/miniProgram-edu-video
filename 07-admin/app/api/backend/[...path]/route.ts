import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { requireApiAuth } from '@/lib/auth/guard';

export const runtime = 'nodejs';

const BACKEND = (process.env.BACKEND_BASE_URL || 'http://127.0.0.1:3100').replace(/\/$/, '');
const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-me-wechat-edu';

async function proxy(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.res;
  const { path } = await ctx.params;
  const incoming = new URL(req.url);
  const target = `${BACKEND}/api/${path.map(encodeURIComponent).join('/')}${incoming.search}`;
  const token = jwt.sign({ uid: auth.user.id, scope: 'app' }, JWT_SECRET, { expiresIn: '5m' });
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, Accept: req.headers.get('accept') || 'application/json' };
  const ct = req.headers.get('content-type');
  if (ct) headers['Content-Type'] = ct;

  const method = req.method.toUpperCase();
  let body: BodyInit | undefined;
  if (!['GET', 'HEAD'].includes(method)) {
    const buf = Buffer.from(await req.arrayBuffer());
    body = new Uint8Array(buf);
  }
  try {
    const res = await fetch(target, { method, headers, body, cache: 'no-store' as any });
    const outHeaders = new Headers();
    const resCt = res.headers.get('content-type');
    if (resCt) outHeaders.set('Content-Type', resCt);
    const cd = res.headers.get('content-disposition');
    if (cd) outHeaders.set('Content-Disposition', cd);
    outHeaders.set('Cache-Control', 'no-store');
    const data = method === 'HEAD' ? null : await res.arrayBuffer();
    return new NextResponse(data, { status: res.status, headers: outHeaders });
  } catch (err: any) {
    return NextResponse.json({ code: 5020, msg: `后端服务不可用：${err?.message || 'fetch failed'}`, data: null }, { status: 502 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;
export const PATCH = proxy;
