import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, validateSessionToken, type SessionCheck } from './session';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function getSessionUser(): Promise<SessionCheck> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return { error: 'NO_SESSION' };
  return validateSessionToken(token);
}

export async function requireApiAuth() {
  const r = await getSessionUser();
  if ('error' in r) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: '未登录或会话已失效', code: r.error }, { status: 401, headers: NO_STORE }),
    };
  }
  return { ok: true as const, user: r.user, sessionId: r.sessionId, deviceType: r.deviceType };
}

export function jsonError(message: string, status = 400, code = 'BAD_REQUEST') {
  return NextResponse.json({ error: message, code }, { status, headers: NO_STORE });
}
