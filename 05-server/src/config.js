const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), override: true })

const bool = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase())
}

const int = (value, fallback) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

const mediaRoot = path.resolve(
  process.env.MEDIA_ROOT || process.env.STORAGE_ROOT || path.join(__dirname, '..', 'storage')
)

module.exports = {
  env: process.env.NODE_ENV || 'development',
  trustProxy: process.env.TRUST_PROXY || '',
  port: int(process.env.PORT, 3100),
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || `http://127.0.0.1:${int(process.env.PORT, 3100)}`).replace(/\/$/, ''),
  webUploadUrl: process.env.WEB_UPLOAD_URL || `http://127.0.0.1:${int(process.env.PORT, 3100)}/upload`,
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: int(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'weChat_edu',
    connectionLimit: int(process.env.DB_POOL_SIZE, 10),
    charset: 'utf8mb4',
    timezone: 'local',
    dateStrings: true
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-only-change-me-wechat-edu',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    uploadExpiresIn: process.env.JWT_UPLOAD_EXPIRES_IN || '30m'
  },
  authMode: (process.env.AUTH_MODE || 'mock').toLowerCase(),
  webLoginKey: process.env.WEB_LOGIN_KEY || '',
  wx: {
    appId: process.env.WX_APPID || '',
    appSecret: process.env.WX_APP_SECRET || ''
  },
  teacherInviteCode: process.env.TEACHER_INVITE_CODE || 'EDU2026',
  autoApproveTeacher: bool(process.env.AUTO_APPROVE_TEACHER, false),
  adminOpenids: (process.env.ADMIN_OPENIDS || '').split(',').map(s => s.trim()).filter(Boolean),
  mockPay: bool(process.env.MOCK_PAY, true),
  mediaRoot,
  staticUrlPrefix: '/static/edu',
  upload: {
    maxVideoBytes: int(process.env.MAX_VIDEO_BYTES, 1024 * 1024 * 1024),
    maxImageBytes: int(process.env.MAX_IMAGE_BYTES, 10 * 1024 * 1024),
    maxChunkBytes: int(process.env.MAX_CHUNK_BYTES, 10 * 1024 * 1024),
    defaultChunkBytes: int(process.env.DEFAULT_CHUNK_BYTES, 2 * 1024 * 1024),
    ticketTtlMinutes: int(process.env.UPLOAD_TICKET_TTL_MINUTES, 10)
  },
  ai: {
    provider: process.env.AI_PROVIDER || 'mock',
    apiKey: process.env.AI_API_KEY || '',
    baseUrl: process.env.AI_BASE_URL || '',
    model: process.env.AI_MODEL || ''
  },
  time: {
    heartbeatMaxDelta: int(process.env.HEARTBEAT_MAX_DELTA, 30)
  },
  loginCode: {
    secret: process.env.LOGIN_CODE_SECRET || 'dev-only-change-me-login-code',
    stepSeconds: int(process.env.LOGIN_CODE_STEP_SECONDS, 600)
  }
}
