const jwt = require('jsonwebtoken')
const config = require('../config')
const db = require('../db')
const { ApiError, unauthorized, forbidden } = require('../utils/http')

function signToken(user) {
  return jwt.sign({ uid: user.id, scope: 'app' }, config.jwt.secret, { expiresIn: config.jwt.expiresIn })
}

function signUploadToken(user, ticketId) {
  return jwt.sign(
    { uid: user.id, scope: 'upload', ticketId: ticketId || null },
    config.jwt.secret,
    { expiresIn: config.jwt.uploadExpiresIn }
  )
}

function readBearer(req) {
  const header = req.headers.authorization || ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  return match ? match[1] : ''
}

function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwt.secret)
  } catch (err) {
    return null
  }
}

async function loadUser(uid) {
  return db.one(
    `SELECT id, openid, unionid, nickname, username, avatar, role, real_name, subject_id, bio, phone, phone_verified,
            profile_completed, grade, vip_expire_at, audit_status, audit_remark, status,
            last_login_at, created_at, updated_at
       FROM weChat_user WHERE id = ? LIMIT 1`,
    [uid]
  )
}

async function authRequired(req, res, next) {
  const token = readBearer(req)
  const payload = token && verifyToken(token)
  if (!payload || payload.scope === 'upload') return next(unauthorized())
  try {
    const user = await loadUser(payload.uid)
    if (!user) return next(unauthorized('用户不存在'))
    if (Number(user.status) !== 1) return next(new ApiError(1003, '用户已被禁用'))
    req.user = user
    req.tokenPayload = payload
    next()
  } catch (err) {
    next(err)
  }
}

async function optionalAuth(req, res, next) {
  const token = readBearer(req)
  const payload = token && verifyToken(token)
  if (!payload || payload.scope === 'upload') return next()
  try {
    const user = await loadUser(payload.uid)
    if (user && Number(user.status) === 1) req.user = user
    next()
  } catch (err) {
    next(err)
  }
}

// 上传接口既接受小程序 JWT，也接受电脑端一次性兑换的 scope=upload token
async function uploadAuth(req, res, next) {
  const token = readBearer(req)
  const payload = token && verifyToken(token)
  if (!payload) return next(unauthorized())
  if (payload.scope === 'upload') {
    try {
      const user = await loadUser(payload.uid)
      if (!user || Number(user.status) !== 1) return next(unauthorized('用户不存在或已禁用'))
      req.user = user
      req.tokenPayload = payload
      return next()
    } catch (err) {
      return next(err)
    }
  }
  try {
    const user = await loadUser(payload.uid)
    if (!user || Number(user.status) !== 1) return next(unauthorized('用户不存在或已禁用'))
    req.user = user
    req.tokenPayload = payload
    next()
  } catch (err) {
    next(err)
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized())
    if (!roles.map(Number).includes(Number(req.user.role))) return next(forbidden())
    next()
  }
}

function requireAdmin(req, res, next) {
  if (!req.user) return next(unauthorized())
  if (Number(req.user.role) !== 9) return next(forbidden('仅管理员可操作'))
  next()
}

function requireTeacherActive(req, res, next) {
  if (!req.user) return next(unauthorized())
  const role = Number(req.user.role)
  // 管理员也可使用老师端功能（上传/建班/布置作业等），操作归属到管理员本人
  if (role !== 2 && role !== 9) return next(forbidden('仅老师可操作'))
  if (role === 2 && Number(req.user.audit_status) !== 2) return next(forbidden('老师资料未通过审核'))
  next()
}

module.exports = {
  signToken,
  signUploadToken,
  verifyToken,
  authRequired,
  optionalAuth,
  uploadAuth,
  requireRole,
  requireAdmin,
  requireTeacherActive
}
