const express = require('express')
const config = require('../config')
const db = require('../db')
const { signToken, authRequired } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, ApiError, forbidden, unauthorized, notFound } = require('../utils/http')
const { nowText } = require('../utils/date')
const { toUser } = require('../utils/serialize')
const loginCodeService = require('../services/loginCode')

const router = express.Router()

async function getTeacherGrades(userId) {
  const rows = await db.query(
    'SELECT grade FROM weChat_teacher_grade WHERE teacher_id = ? ORDER BY grade ASC',
    [userId]
  )
  return rows.map(r => Number(r.grade))
}

async function userPayload(user) {
  const data = { user: toUser(user) }
  if (Number(user.role) === 2) data.teacherGrades = await getTeacherGrades(user.id)
  return data
}

async function ensureDevUser(roleKey) {
  const map = {
    student: { openid: 'dev_student', role: 1, nickname: '林小满', grade: 8, audit: 0, subjectId: null },
    teacher: { openid: 'dev_teacher', role: 2, nickname: '王强老师', realName: '王强', grade: null, audit: 2, subjectId: 2 },
    admin: { openid: 'dev_admin', role: 9, nickname: '平台管理员', grade: null, audit: 0, subjectId: null }
  }
  const conf = map[roleKey]
  if (!conf) throw badRequest('role 只能是 student/teacher/admin')

  let user = await db.one('SELECT * FROM weChat_user WHERE openid = ? LIMIT 1', [conf.openid])
  if (!user) {
    const now = nowText()
    const result = await db.query(
      `INSERT INTO weChat_user
        (openid, nickname, avatar, role, real_name, subject_id, bio, profile_completed, grade,
         audit_status, status, last_login_at, created_at, updated_at)
       VALUES (?, ?, '', ?, ?, ?, '', 1, ?, ?, 1, ?, ?, ?)`,
      [conf.openid, conf.nickname, conf.role, conf.realName || '', conf.subjectId, conf.grade, conf.audit, now, now, now]
    )
    user = await db.one('SELECT * FROM weChat_user WHERE id = ?', [result.insertId])
    if (!user.username) {
      await db.query('UPDATE weChat_user SET username = ? WHERE id = ?', [`u${user.id}`, user.id])
      user.username = `u${user.id}`
    }
    if (conf.role === 2) {
      const grades = [7, 8, 9]
      for (const grade of grades) {
        await db.query(
          'INSERT IGNORE INTO weChat_teacher_grade (teacher_id, grade, created_at) VALUES (?, ?, ?)',
          [user.id, grade, now]
        )
      }
    }
  } else {
    await db.query('UPDATE weChat_user SET last_login_at = ?, updated_at = ? WHERE id = ?', [nowText(), nowText(), user.id])
    user.last_login_at = nowText()
    if (!user.username) {
      await db.query('UPDATE weChat_user SET username = ? WHERE id = ?', [`u${user.id}`, user.id])
      user.username = `u${user.id}`
    }
  }
  return user
}

router.post('/dev-login', asyncHandler(async (req, res) => {
  if (config.authMode !== 'mock') throw forbidden('当前环境未开启 dev-login')
  const openid = String(req.body.openid || '').trim()
  if (openid) {
    const user = await db.one('SELECT * FROM weChat_user WHERE openid = ? LIMIT 1', [openid])
    if (!user) throw notFound('demo 账号不存在')
    if (Number(user.status) !== 1) throw new ApiError(1003, '用户已被禁用')
    const payload = await userPayload(user)
    return ok(res, { token: signToken(user), ...payload })
  }
  const role = String(req.body.role || 'student')
  const user = await ensureDevUser(role)
  const payload = await userPayload(user)
  ok(res, { token: signToken(user), ...payload })
}))

router.post('/web-login', asyncHandler(async (req, res) => {
  if (!config.webLoginKey) throw forbidden('网页登录未开启')
  const key = String(req.body.key || '').trim()
  if (key !== config.webLoginKey) throw forbidden('网页访问码错误')
  const openid = String(req.body.openid || '').trim()
  let user
  if (openid) {
    user = await db.one('SELECT * FROM weChat_user WHERE openid = ? LIMIT 1', [openid])
    if (!user) throw notFound('用户不存在')
    if (Number(user.status) !== 1) throw new ApiError(1003, '用户已被禁用')
    await db.query('UPDATE weChat_user SET last_login_at = ?, updated_at = ? WHERE id = ?', [nowText(), nowText(), user.id])
  } else {
    const role = String(req.body.role || 'student')
    user = await ensureDevUser(role)
  }
  const payload = await userPayload(user)
  ok(res, { token: signToken(user), ...payload })
}))

router.post('/wx-login', asyncHandler(async (req, res) => {
  const code = String(req.body.code || '').trim()
  if (!code) throw badRequest('code 不能为空')
  if (!config.wx.appId || !config.wx.appSecret) throw badRequest('服务端未配置 WX_APPID/WX_APP_SECRET')

  const url = new URL('https://api.weixin.qq.com/sns/jscode2session')
  url.searchParams.set('appid', config.wx.appId)
  url.searchParams.set('secret', config.wx.appSecret)
  url.searchParams.set('js_code', code)
  url.searchParams.set('grant_type', 'authorization_code')
  const response = await fetch(url.toString())
  const wxData = await response.json()
  if (!wxData.openid) {
    throw new ApiError(1001, `微信登录失败：${wxData.errmsg || '无 openid'}`)
  }

  let user = await db.one('SELECT * FROM weChat_user WHERE openid = ? LIMIT 1', [wxData.openid])
  if (!user) {
    const role = config.adminOpenids.includes(wxData.openid) ? 9 : 1
    const now = nowText()
    const result = await db.query(
      `INSERT INTO weChat_user
        (openid, unionid, nickname, avatar, role, profile_completed, audit_status, status, last_login_at, created_at, updated_at)
       VALUES (?, ?, '', '', ?, 0, 0, 1, ?, ?, ?)`,
      [wxData.openid, wxData.unionid || null, role, now, now, now]
    )
    user = await db.one('SELECT * FROM weChat_user WHERE id = ?', [result.insertId])
    await db.query('UPDATE weChat_user SET username = ? WHERE id = ?', [`u${user.id}`, user.id])
    user.username = `u${user.id}`
  } else {
    if (Number(user.status) !== 1) throw new ApiError(1003, '用户已被禁用')
    await db.query('UPDATE weChat_user SET last_login_at = ?, updated_at = ? WHERE id = ?', [nowText(), nowText(), user.id])
    if (!user.username) {
      await db.query('UPDATE weChat_user SET username = ? WHERE id = ?', [`u${user.id}`, user.id])
      user.username = `u${user.id}`
    }
  }
  const payload = await userPayload(user)
  ok(res, { token: signToken(user), ...payload })
}))

// 小程序「我的 → 登录验证码」：返回当前账号的 6 位登录验证码（每 10 分钟时间槽刷新）
router.get('/login-code', authRequired, asyncHandler(async (req, res) => {
  const info = loginCodeService.computeLoginCode(req.user.id)
  res.setHeader('Cache-Control', 'no-store')
  ok(res, {
    code: info.code,
    displayCode: info.displayCode,
    refreshMinutes: info.refreshMinutes,
    stepSeconds: info.stepSeconds,
    expireAt: new Date(info.expiresAtMs).toISOString(),
    expiresAt: new Date(info.expiresAtMs).toISOString(),
    remainingSeconds: info.remainingSeconds
  })
}))

router.post('/complete-profile', authRequired, asyncHandler(async (req, res) => {
  const user = req.user
  const role = Number(req.body.role)
  const nickname = String(req.body.nickname || '').trim().slice(0, 64)
  const avatar = String(req.body.avatar || '').trim().slice(0, 500)
  if (![1, 2].includes(role)) throw badRequest('role 只能是 1（学生）或 2（老师）')
  if (!nickname) throw badRequest('昵称不能为空')

  const now = nowText()
  if (role === 1) {
    const grade = Number(req.body.grade)
    if (!Number.isInteger(grade) || grade < 1 || grade > 12) throw badRequest('请选择 1-12 年级')
    await db.query(
      `UPDATE weChat_user
          SET nickname = ?, avatar = ?, role = 1, grade = ?, profile_completed = 1,
              audit_status = 0, updated_at = ?
        WHERE id = ?`,
      [nickname, avatar, grade, now, user.id]
    )
  } else {
    const inviteCode = String(req.body.inviteCode || '').trim().toUpperCase()
    if (inviteCode !== config.teacherInviteCode.toUpperCase()) throw new ApiError(1002, '教师邀请码错误')
    const realName = String(req.body.realName || '').trim().slice(0, 32)
    const subjectId = Number(req.body.subjectId)
    const grades = Array.isArray(req.body.grades)
      ? [...new Set(req.body.grades.map(Number).filter(g => Number.isInteger(g) && g >= 1 && g <= 12))]
      : []
    if (!realName) throw badRequest('请填写真实姓名')
    if (!Number.isInteger(subjectId) || subjectId <= 0) throw badRequest('请选择任教学科')
    if (!grades.length) throw badRequest('请选择至少一个任教年级')
    const subject = await db.one('SELECT id FROM weChat_subject WHERE id = ? AND status = 1', [subjectId])
    if (!subject) throw badRequest('学科不存在')

    const auditStatus = config.autoApproveTeacher ? 2 : 1
    await db.transaction(async conn => {
      await conn.query(
        `UPDATE weChat_user
            SET nickname = ?, avatar = ?, role = 2, real_name = ?, subject_id = ?, grade = NULL,
                profile_completed = 1, audit_status = ?, audit_remark = '', updated_at = ?
          WHERE id = ?`,
        [nickname, avatar, realName, subjectId, auditStatus, now, user.id]
      )
      await conn.query('DELETE FROM weChat_teacher_grade WHERE teacher_id = ?', [user.id])
      for (const grade of grades) {
        await conn.query(
          'INSERT INTO weChat_teacher_grade (teacher_id, grade, created_at) VALUES (?, ?, ?)',
          [user.id, grade, now]
        )
      }
    })
  }

  const fresh = await db.one('SELECT * FROM weChat_user WHERE id = ?', [user.id])
  const payload = await userPayload(fresh)
  ok(res, payload)
}))

router.post('/logout', authRequired, asyncHandler(async (req, res) => {
  ok(res, null)
}))

router.get('/me', authRequired, asyncHandler(async (req, res) => {
  const payload = await userPayload(req.user)
  ok(res, payload)
}))

module.exports = router
