import crypto from 'node:crypto';

const STEP_DEFAULT = 600;

function stepSeconds() {
  const n = Number(process.env.LOGIN_CODE_STEP_SECONDS || STEP_DEFAULT);
  return Number.isFinite(n) && n >= 60 ? Math.floor(n) : STEP_DEFAULT;
}

// 与 05-server/src/services/loginCode.js 保持完全一致（同一 LOGIN_CODE_SECRET）
export function slotOf(timestampMs: number = Date.now()) {
  return Math.floor(Math.floor(timestampMs / 1000) / stepSeconds());
}

export function computeLoginCode(userId: number, timestampMs: number = Date.now()) {
  const step = stepSeconds();
  const slot = slotOf(timestampMs);
  const secret = String(process.env.LOGIN_CODE_SECRET || '');
  const digest = crypto.createHmac('sha256', secret).update(`${userId}:${slot}`).digest();
  const num = digest.readUInt32BE(0) % 1000000;
  const code = String(num).padStart(6, '0');
  const expiresAtMs = (slot + 1) * step * 1000;
  return {
    code,
    displayCode: code.slice(0, 3) + ' ' + code.slice(3),
    slot,
    refreshMinutes: Math.round(step / 60),
    stepSeconds: step,
    expiresAtMs,
    remainingSeconds: Math.max(0, Math.ceil((expiresAtMs - timestampMs) / 1000)),
  };
}

export function timingSafeEqualCode(a: string, b: string) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}
