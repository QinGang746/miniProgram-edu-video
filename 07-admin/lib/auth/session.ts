import crypto from 'node:crypto';
import { query, execute } from '@/lib/db';
import { roleKeyOf, roleNameOf, maskPhone, type AuthUser } from './modes';

export const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME || 'wechat_edu_session';
export const IDLE_HOURS = Number(process.env.SESSION_IDLE_HOURS || 2);
export const SESSION_TTL_DAYS = Math.max(1, Math.min(30, Number(process.env.SESSION_TTL_DAYS || 7)));

const g = globalThis as unknown as { __eduLastSeen?: Map<number, number> };
const lastSeenWrite: Map<number, number> = (g.__eduLastSeen ??= new Map());

export function newSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function clientIp(req: Request) {
  const xff = req.headers.get('x-forwarded-for');
  const raw = xff ? xff.split(',')[0] : req.headers.get('x-real-ip') ?? '127.0.0.1';
  return raw.trim().slice(0, 45) || '127.0.0.1';
}

export function isHttpsRequest(req: Request) {
  const xf = req.headers.get('x-forwarded-proto');
  if (xf) return xf.split(',')[0].trim().toLowerCase() === 'https';
  try { return new URL(req.url).protocol === 'https:'; } catch { return false; }
}

export type SessionCheck =
  | { user: AuthUser; sessionId: number; deviceType: string }
  | { error: 'NO_SESSION' | 'SESSION_REVOKED' | 'SESSION_EXPIRED' | 'SESSION_INVALID' };

type SessionRow = {
  session_id: number; revoked_at: string | null; device_type: string;
  expired: number; idle: number;
  id: number; username: string | null; nickname: string; avatar: string; role: number;
  status: number; real_name: string; subject_id: number | null; bio: string;
  phone: string; phone_verified: number; grade: number | null; vip_expire_at: string | null;
  audit_status: number; audit_remark: string; profile_completed: number;
  last_login_at: string | null; subject_name?: string | null; grade_name?: string | null;
};

function rowToUser(r: SessionRow): AuthUser {
  const role = Number(r.role);
  return {    id: Number(r.id),
    username: r.username || `u${r.id}`,
    nickname: r.nickname || '',
    avatar: r.avatar || '',
    role,
    roleKey: roleKeyOf(role),
    roleName: roleNameOf(role),
    realName: r.real_name || '',
    subjectId: r.subject_id == null ? null : Number(r.subject_id),
    subjectName: r.subject_name || '',
    bio: r.bio || '',
    phone: r.phone || '',
    phoneMasked: maskPhone(r.phone || ''),
    phoneVerified: Number(r.phone_verified || 0) === 1,
    grade: r.grade == null ? null : Number(r.grade),
    gradeName: r.grade_name || '',
    auditStatus: Number(r.audit_status || 0),
    auditRemark: r.audit_remark || '',
    vipExpireAt: r.vip_expire_at || null,
    profileCompleted: Number(r.profile_completed || 0) === 1,
    status: Number(r.status || 0),
    lastLoginAt: r.last_login_at || null,
  };
}

export function mapUserRow(r: SessionRow): AuthUser {
  return rowToUser(r);
}

export async function validateSessionToken(token: string): Promise<SessionCheck> {
  if (!token) return { error: 'NO_SESSION' };
  const rows = await query<SessionRow>(
    `SELECT s.id session_id, s.revoked_at, s.device_type,
            (s.expires_at <= NOW()) AS expired,
            (s.last_seen_at < DATE_SUB(NOW(), INTERVAL ? HOUR)) AS idle,
            u.id, u.username, u.nickname, u.avatar, u.role, u.status, u.real_name, u.subject_id, u.bio,
            u.phone, u.phone_verified, u.grade, u.vip_expire_at, u.audit_status, u.audit_remark,
            u.profile_completed, u.last_login_at, s.name AS subject_name, g.name AS grade_name
       FROM weChat_admin_session s
       JOIN weChat_user u ON u.id = s.user_id
       LEFT JOIN weChat_subject s2 ON s2.id = u.subject_id
       LEFT JOIN weChat_grade g ON g.grade = u.grade
      WHERE s.token_hash = ?
      LIMIT 1`.replace('s.name AS subject_name', 's2.name AS subject_name'),
    [IDLE_HOURS, hashToken(token)],
  );
  const r = rows[0];
  if (!r) return { error: 'NO_SESSION' };
  if (r.revoked_at) return { error: 'SESSION_REVOKED' };
  if (Number(r.expired) === 1 || Number(r.idle) === 1) {
    await execute(`UPDATE weChat_admin_session SET revoked_at = NOW(), revoke_reason = 'EXPIRED' WHERE id = ? AND revoked_at IS NULL`, [r.session_id]);
    return { error: 'SESSION_EXPIRED' };
  }
  if (Number(r.status) !== 1) {
    await execute(`UPDATE weChat_admin_session SET revoked_at = NOW(), revoke_reason = 'ADMIN' WHERE id = ? AND revoked_at IS NULL`, [r.session_id]);
    return { error: 'SESSION_INVALID' };
  }
  const sid = Number(r.session_id);
  const now = Date.now();
  if (now - (lastSeenWrite.get(sid) ?? 0) >= 60_000) {
    lastSeenWrite.set(sid, now);
    execute(`UPDATE weChat_admin_session SET last_seen_at = NOW() WHERE id = ? AND last_seen_at < DATE_SUB(NOW(), INTERVAL 60 SECOND)`, [sid]).catch(() => {});
  }
  return { user: rowToUser(r), sessionId: sid, deviceType: r.device_type || 'desktop' };
}

export async function createSession(userId: number, ip: string, userAgent: string, deviceType = 'desktop') {
  // 同设备类型只保留一个会话
  await execute(
    `UPDATE weChat_admin_session
        SET revoked_at = NOW(), revoke_reason = 'KICKED'
      WHERE user_id = ? AND device_type = ? AND revoked_at IS NULL`,
    [userId, deviceType],
  );
  const token = newSessionToken();
  const hash = hashToken(token);
  const ua = String(userAgent || '').slice(0, 255);
  await execute(
    `INSERT INTO weChat_admin_session
      (user_id, token_hash, device_type, ip, user_agent, expires_at, last_seen_at, created_at)
     VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY), NOW(), NOW())`,
    [userId, hash, deviceType, ip, ua, SESSION_TTL_DAYS],
  );
  await execute('UPDATE weChat_user SET last_login_at = ?, updated_at = NOW() WHERE id = ?', [new Date().toISOString().slice(0, 19).replace('T', ' '), userId]);
  return token;
}

export async function revokeToken(token: string, reason: string) {
  if (!token) return;
  await execute(
    `UPDATE weChat_admin_session SET revoked_at = NOW(), revoke_reason = ? WHERE token_hash = ? AND revoked_at IS NULL`,
    [reason.slice(0, 32), hashToken(token)],
  );
}
