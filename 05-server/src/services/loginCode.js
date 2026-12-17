const crypto = require('crypto')
const config = require('../config')

function stepSeconds() {
  const n = Number(config.loginCode && config.loginCode.stepSeconds)
  return Number.isFinite(n) && n >= 60 ? Math.floor(n) : 600
}

function slotOf(timestampMs) {
  const seconds = Math.floor((timestampMs == null ? Date.now() : timestampMs) / 1000)
  return Math.floor(seconds / stepSeconds())
}

// 与 07-admin/lib/auth/loginCode.ts 保持完全一致
function computeLoginCode(userId, timestampMs) {
  const step = stepSeconds()
  const nowMs = timestampMs == null ? Date.now() : timestampMs
  const slot = slotOf(nowMs)
  const secret = String((config.loginCode && config.loginCode.secret) || '')
  const digest = crypto.createHmac('sha256', secret).update(`${userId}:${slot}`).digest()
  const num = digest.readUInt32BE(0) % 1000000
  const code = String(num).padStart(6, '0')
  const expiresAtMs = (slot + 1) * step * 1000
  return {
    code,
    displayCode: code.slice(0, 3) + ' ' + code.slice(3),
    slot,
    refreshMinutes: Math.round(step / 60),
    stepSeconds: step,
    expiresAtMs,
    remainingSeconds: Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000))
  }
}

module.exports = { stepSeconds, slotOf, computeLoginCode }
