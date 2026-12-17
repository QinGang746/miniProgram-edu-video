import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { computeLoginCode, timingSafeEqualCode } from '@/lib/auth/loginCode';
import { createSession, SESSION_COOKIE, SESSION_TTL_DAYS, clientIp, isHttpsRequest, mapUserRow } from '@/lib/auth/session';

export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };
const ipHits = new Map<string, number[]>();

function normalizePhone(value: string) {
  let phone = String(value || '').replace(/[\s-]/g, '');
  if (/^\+?86\d{11}$/.test(phone)) phone = phone.replace(/^\+?86/, '');
  return phone;
}

function checkIpRate(ip: string) {
  const now = Date.now();
  const list = (ipHits.get(ip) || []).filter(t => now - t < 60_000);
  ipHits.set(ip, list);
  return list.length < 10;
}

function noteIpFail(ip: string) {
  const now = Date.now();
  const list = (ipHits.get(ip) || []).filter(t => now - t < 60_000);
  list.push(now);
  ipHits.set(ip, list);
}

async function logLogin(entry: { userId?: number | null; account: string; role?: number; ip: string; ua: string; result: 0 | 1; reason: string }) {
  try {
    await execute(
      `INSERT INTO weChat_admin_login_log (user_id, account, role, ip, user_agent, result, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [entry.userId == null ? null : entry.userId, entry.account.slice(0, 64), entry.role || 0, entry.ip, entry.ua.slice(0, 255), entry.result, entry.reason.slice(0, 64)],
    );
  } catch { /* 日志失败不影响登录 */ }
}

async function isAccountLocked(account: string) {
  try {
    const rows = await query<{ result: number }>(
      `SELECT result FROM weChat_admin_login_log
        WHERE account = ? AND created_at > DATE_SUB(NOW(), INTERVAL 15 MINUTE)
        ORDER BY id DESC LIMIT 5`,
      [account.slice(0, 64)],
    );
    return rows.length >= 5 && rows.every(r => Number(r.result) === 0);
  } catch { return false; }
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const ua = String(req.headers.get('user-agent') || '');
  if (!checkIpRate(ip)) {
    return NextResponse.json({ error: '请求过于频繁，请稍后再试', code: 'RATE_LIMITED' }, { status: 429, headers: NO_STORE });
  }
  let body: any = {};
  try { body = await req.json(); } catch { body = {}; }
  const rawAccount = String(body.account || '').trim();
  const code = String(body.code || '').trim();
  const normalized = /^\+?86\d{11}$|^1[3-9]\d{9}$/.test(rawAccount.replace(/[\s-]/g, ''))
    ? normalizePhone(rawAccount)
    : rawAccount.toLowerCase();
  const isPhone = /^1[3-9]\d{9}$/.test(normalized);
  const accountLog = isPhone ? normalized : normalized.slice(0, 64);

  if (!rawAccount || !/^\d{6}$/.test(code)) {
    noteIpFail(ip);
    await logLogin({ account: accountLog, ip, ua, result: 0, reason: 'BAD_INPUT' });
    return NextResponse.json({ error: '账号或验证码错误', code: 'BAD_CREDENTIALS' }, { status: 400, headers: NO_STORE });
  }

  await new Promise(r => setTimeout(r, 300)); // 防抖

  if (await isAccountLocked(accountLog)) {
    noteIpFail(ip);
    await logLogin({ account: accountLog, ip, ua, result: 0, reason: 'LOCKED' });
    return NextResponse.json({ error: '登录失败次数过多，请 15 分钟后再试', code: 'LOGIN_LOCKED' }, { status: 423, headers: NO_STORE });
  }

  let candidates: any[] = [];
  try {
    if (isPhone) {
      candidates = await query<any>(
        `SELECT u.*, s.name AS subject_name, g.name AS grade_name
           FROM weChat_user u
           LEFT JOIN weChat_subject s ON s.id = u.subject_id
           LEFT JOIN weChat_grade g ON g.grade = u.grade
          WHERE u.phone = ? AND u.phone <> ''`,
        [normalized],
      );
    } else if (/^[a-z0-9_]{2,64}$/.test(normalized)) {
      candidates = await query<any>(
        `SELECT u.*, s.name AS subject_name, g.name AS grade_name
           FROM weChat_user u
           LEFT JOIN weChat_subject s ON s.id = u.subject_id
           LEFT JOIN weChat_grade g ON g.grade = u.grade
          WHERE u.username = ? LIMIT 1`,
        [normalized],
      );
    }
  } catch {
    return NextResponse.json({ error: '服务异常，请稍后重试', code: 'SERVER_ERROR' }, { status: 500, headers: NO_STORE });
  }

  const matched = candidates.filter(c => timingSafeEqualCode(code, computeLoginCode(Number(c.id)).code));
  if (!matched.length) {
    noteIpFail(ip);
    await logLogin({ account: accountLog, ip, ua, result: 0, reason: 'BAD_CREDENTIALS' });
    return NextResponse.json({ error: '账号或验证码错误', code: 'BAD_CREDENTIALS' }, { status: 400, headers: NO_STORE });
  }
  if (matched.length > 1) {
    noteIpFail(ip);
    await logLogin({ account: accountLog, ip, ua, result: 0, reason: 'AMBIGUOUS_ACCOUNT' });
    return NextResponse.json({ error: '该手机号绑定了多个账号，请输入用户名登录', code: 'AMBIGUOUS_ACCOUNT' }, { status: 409, headers: NO_STORE });
  }

  const row = matched[0];
  if (Number(row.status) !== 1) {
    noteIpFail(ip);
    await logLogin({ userId: Number(row.id), account: accountLog, role: Number(row.role), ip, ua, result: 0, reason: 'DISABLED' });
    return NextResponse.json({ error: '账号不可用，请联系管理员', code: 'ACCOUNT_DISABLED' }, { status: 403, headers: NO_STORE });
  }

  try {
    const token = await createSession(Number(row.id), ip, ua, 'desktop');
    await logLogin({ userId: Number(row.id), account: accountLog, role: Number(row.role), ip, ua, result: 1, reason: 'OK' });
    const res = NextResponse.json({ ok: true, user: mapUserRow(row) }, { headers: NO_STORE });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttpsRequest(req),
      path: '/',
      maxAge: SESSION_TTL_DAYS * 24 * 3600,
    });
    return res;
  } catch {
    return NextResponse.json({ error: '创建会话失败，请稍后重试', code: 'SERVER_ERROR' }, { status: 500, headers: NO_STORE });
  }
}
