import { NextResponse, type NextRequest } from 'next/server';

// Next.js 16 middleware（proxy.ts）：只做有无会话 Cookie 的乐观检查
const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME || 'wechat_edu_session';
const BASE = '/admin';
const PUBLIC_PAGES = new Set(['/login', '/403']);
const PUBLIC_APIS = new Set(['/api/auth/login']);
const STATIC_RE = /\.(?:png|jpe?g|gif|svg|ico|webp|css|js|map|woff2?|ttf|eot)$/i;

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/_next') || pathname.startsWith('/__next') || pathname.includes('/_next/')) return NextResponse.next();

  const clean = pathname.startsWith(BASE) ? pathname.slice(BASE.length) || '/' : pathname;
  if (STATIC_RE.test(clean)) return NextResponse.next();
  if (PUBLIC_PAGES.has(clean) || PUBLIC_APIS.has(clean)) return NextResponse.next();

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token) return NextResponse.next();

  if (clean.startsWith('/api/')) {
    return NextResponse.json(
      { error: '未登录或会话已失效', code: 'NO_SESSION' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const url = req.nextUrl.clone();
  // nextUrl 已带 basePath，这里只填应用内路径，Next 会自动补 /admin 前缀
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next|__next|favicon.ico).*)'],
};
