const express = require('express')
const db = require('../db')
const features = require('../services/features')
const { authRequired, requireAdmin } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, notFound, pageParams, pageResult } = require('../utils/http')
const { nowText } = require('../utils/date')
const { toUser } = require('../utils/serialize')

const router = express.Router()

router.use(authRequired, requireAdmin)

router.get('/stats', asyncHandler(async (req, res) => {
  const users = await db.one('SELECT COUNT(*) AS total FROM weChat_user')
  const teachers = await db.one('SELECT COUNT(*) AS total FROM weChat_user WHERE role = 2 AND audit_status = 2')
  const pending = await db.one('SELECT COUNT(*) AS total FROM weChat_user WHERE role = 2 AND audit_status = 1')
  const videos = await db.one('SELECT COUNT(*) AS total FROM weChat_video WHERE status = 1')
  const classes = await db.one('SELECT COUNT(*) AS total FROM weChat_class WHERE status = 1')
  ok(res, {
    userCount: Number(users.total || 0),
    teacherCount: Number(teachers.total || 0),
    pendingTeacher: Number(pending.total || 0),
    videoCount: Number(videos.total || 0),
    classCount: Number(classes.total || 0)
  })
}))

router.get('/teachers', asyncHandler(async (req, res) => {
  const { page, pageSize, offset } = pageParams(req)
  const where = ['u.role = 2']
  const params = []
  if (req.query.status !== undefined && req.query.status !== '') {
    where.push('u.audit_status = ?'); params.push(Number(req.query.status))
  }
  const total = await db.one(`SELECT COUNT(*) AS total FROM weChat_user u WHERE ${where.join(' AND ')}`, params)
  const rows = await db.query(
    `SELECT u.*, s.name AS subject_name
       FROM weChat_user u LEFT JOIN weChat_subject s ON s.id = u.subject_id
      WHERE ${where.join(' AND ')}
      ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  )
  const ids = rows.map(r => Number(r.id))
  let gradesMap = {}
  if (ids.length) {
    const gradeRows = await db.query(
      'SELECT teacher_id, grade FROM weChat_teacher_grade WHERE teacher_id IN (?) ORDER BY grade',
      [ids]
    )
    gradeRows.forEach(g => {
      const key = Number(g.teacher_id)
      if (!gradesMap[key]) gradesMap[key] = []
      gradesMap[key].push(Number(g.grade))
    })
  }
  ok(res, pageResult(rows.map(r => ({
    ...toUser(r),
    subjectName: r.subject_name || '',
    teacherGrades: gradesMap[Number(r.id)] || []
  })), page, pageSize, Number(total.total)))
}))

router.post('/teachers/:id/audit', asyncHandler(async (req, res) => {
  const id = Number(req.params.id)
  const status = Number(req.body.status)
  if (![2, 3].includes(status)) throw badRequest('status 只能是 2（通过）或 3（驳回）')
  const teacher = await db.one('SELECT * FROM weChat_user WHERE id = ? AND role = 2', [id])
  if (!teacher) throw notFound('老师不存在')
  if (Number(teacher.id) === Number(req.user.id)) throw badRequest('不能审核自己')
  const remark = String(req.body.remark || '').slice(0, 255)
  await db.query(
    'UPDATE weChat_user SET audit_status = ?, audit_remark = ?, audited_by = ?, audited_at = ?, updated_at = ? WHERE id = ?',
    [status, remark, req.user.id, nowText(), nowText(), id]
  )
  const fresh = await db.one('SELECT * FROM weChat_user WHERE id = ?', [id])
  ok(res, { user: toUser(fresh) })
}))

router.get('/users', asyncHandler(async (req, res) => {
  const { page, pageSize, offset } = pageParams(req)
  const where = []
  const params = []
  const keyword = String(req.query.keyword || '').trim()
  if (keyword) {
    where.push('(u.username LIKE ? OR u.nickname LIKE ? OR u.phone LIKE ?)')
    const kw = `%${keyword.slice(0, 50)}%`
    params.push(kw, kw, kw)
  }
  if (req.query.role !== undefined && req.query.role !== '') {
    where.push('u.role = ?'); params.push(Number(req.query.role))
  }
  if (req.query.status !== undefined && req.query.status !== '') {
    where.push('u.status = ?'); params.push(Number(req.query.status))
  }
  if (req.query.auditStatus !== undefined && req.query.auditStatus !== '') {
    where.push('u.audit_status = ?'); params.push(Number(req.query.auditStatus))
  }
  if (req.query.grade !== undefined && req.query.grade !== '') {
    where.push('u.grade = ?'); params.push(Number(req.query.grade))
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const total = await db.one(`SELECT COUNT(*) AS total FROM weChat_user u ${whereSql}`, params)
  const rows = await db.query(
    `SELECT u.*, s.name AS subject_name
       FROM weChat_user u LEFT JOIN weChat_subject s ON s.id = u.subject_id
      ${whereSql}
      ORDER BY u.id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  )
  const ids = rows.map(r => Number(r.id))
  let gradesMap = {}
  if (ids.length) {
    const gradeRows = await db.query(
      'SELECT teacher_id, grade FROM weChat_teacher_grade WHERE teacher_id IN (?) ORDER BY grade',
      [ids]
    )
    gradeRows.forEach(g => {
      const key = Number(g.teacher_id)
      if (!gradesMap[key]) gradesMap[key] = []
      gradesMap[key].push(Number(g.grade))
    })
  }
  const statRows = await db.query(
    `SELECT
       COUNT(*) AS userCount,
       SUM(CASE WHEN role = 1 THEN 1 ELSE 0 END) AS studentCount,
       SUM(CASE WHEN role = 2 THEN 1 ELSE 0 END) AS teacherRoleCount,
       SUM(CASE WHEN role = 2 AND audit_status = 2 THEN 1 ELSE 0 END) AS teacherCount,
       SUM(CASE WHEN role = 2 AND audit_status = 1 THEN 1 ELSE 0 END) AS pendingTeacherCount,
       SUM(CASE WHEN role = 9 THEN 1 ELSE 0 END) AS adminCount,
       SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS disabledCount
     FROM weChat_user`
  )
  const st = statRows[0] || {}
  const stats = {
    userCount: Number(st.userCount || 0),
    studentCount: Number(st.studentCount || 0),
    teacherCount: Number(st.teacherCount || 0),
    pendingTeacherCount: Number(st.pendingTeacherCount || 0),
    adminCount: Number(st.adminCount || 0),
    disabledCount: Number(st.disabledCount || 0)
  }
  const list = rows.map(r => {
    const base = toUser(r)
    const openid = String(r.openid || '')
    return {
      ...base,
      username: r.username || `u${r.id}`,
      phone: r.phone || '',
      phoneVerified: Number(r.phone_verified || 0) === 1,
      subjectName: r.subject_name || '',
      teacherGrades: gradesMap[Number(r.id)] || [],
      openidMasked: openid ? (openid.length > 8 ? openid.slice(0, 4) + '****' + openid.slice(-4) : openid) : '',
      lastLoginAt: r.last_login_at || null
    }
  })
  const result = pageResult(list, page, pageSize, Number(total.total || 0))
  result.stats = stats
  ok(res, result)
}))

router.put('/users/:id/status', asyncHandler(async (req, res) => {
  const id = Number(req.params.id)
  const status = Number(req.body.status)
  if (![0, 1].includes(status)) throw badRequest('status 只能是 0/1')
  const user = await db.one('SELECT * FROM weChat_user WHERE id = ?', [id])
  if (!user) throw notFound('用户不存在')
  if (Number(user.role) === 9) throw badRequest('不能禁用管理员')
  await db.query('UPDATE weChat_user SET status = ?, updated_at = ? WHERE id = ?', [status, nowText(), id])
  ok(res, null)
}))

router.get('/features', asyncHandler(async (req, res) => {
  const flags = await db.query('SELECT * FROM weChat_feature_flag ORDER BY feature_key ASC')
  const counts = await db.query(
    'SELECT feature_key, COUNT(*) AS total FROM weChat_feature_whitelist WHERE status = 1 GROUP BY feature_key'
  )
  const countMap = {}
  counts.forEach(c => { countMap[c.feature_key] = Number(c.total) })
  ok(res, flags.map(f => ({
    key: f.feature_key,
    name: f.name,
    enabled: Number(f.enabled) === 1,
    description: f.description || '',
    whitelistCount: countMap[f.feature_key] || 0
  })))
}))

router.get('/features/:key', asyncHandler(async (req, res) => {
  const key = String(req.params.key)
  const flag = await features.getFlag(key)
  if (!flag) throw notFound('功能开关不存在')
  const whitelist = await db.query(
    'SELECT * FROM weChat_feature_whitelist WHERE feature_key = ? ORDER BY scope_type ASC, id ASC',
    [key]
  )
  ok(res, {
    key: flag.feature_key,
    name: flag.name,
    enabled: Number(flag.enabled) === 1,
    description: flag.description || '',
    whitelist: whitelist.map(w => ({
      id: Number(w.id),
      scopeType: Number(w.scope_type),
      scopeValue: w.scope_value,
      status: Number(w.status),
      expireAt: w.expire_at || null
    }))
  })
}))

router.put('/features/:key', asyncHandler(async (req, res) => {
  const key = String(req.params.key)
  if (req.body.enabled === undefined) throw badRequest('enabled 不能为空')
  const flag = await features.setFlag(key, !!req.body.enabled, req.body.description)
  if (!flag) throw notFound('功能开关不存在')
  ok(res, {
    key: flag.feature_key,
    enabled: Number(flag.enabled) === 1,
    description: flag.description || ''
  })
}))

router.get('/features/:key/whitelist', asyncHandler(async (req, res) => {
  const key = String(req.params.key)
  const flag = await features.getFlag(key)
  if (!flag) throw notFound('功能开关不存在')
  const rows = await db.query(
    'SELECT * FROM weChat_feature_whitelist WHERE feature_key = ? ORDER BY scope_type ASC, id ASC',
    [key]
  )
  ok(res, rows.map(w => ({
    id: Number(w.id),
    scopeType: Number(w.scope_type),
    scopeValue: w.scope_value,
    status: Number(w.status),
    expireAt: w.expire_at || null
  })))
}))

router.post('/features/:key/whitelist', asyncHandler(async (req, res) => {
  const key = String(req.params.key)
  const flag = await features.getFlag(key)
  if (!flag) throw notFound('功能开关不存在')
  const scopeType = Number(req.body.scopeType)
  const scopeValue = String(req.body.scopeValue || '').trim()
  if (![1, 2, 3].includes(scopeType)) throw badRequest('scopeType 只能是 1/2/3')
  if (!scopeValue) throw badRequest('scopeValue 不能为空')
  if (scopeType === 1) {
    const user = await db.one('SELECT id FROM weChat_user WHERE id = ?', [Number(scopeValue)])
    if (!user) throw notFound('用户不存在')
  }
  if (scopeType === 2 && !['1', '2', '9'].includes(scopeValue)) throw badRequest('角色值不合法')
  if (scopeType === 3) {
    const grade = await db.one('SELECT grade FROM weChat_grade WHERE grade = ?', [Number(scopeValue)])
    if (!grade) throw badRequest('年级不存在')
  }
  let expireAt = null
  if (req.body.expireAt) {
    const date = require('../utils/date').toDate(req.body.expireAt)
    if (!date) throw badRequest('expireAt 格式不正确')
    expireAt = nowText(date)
  }
  await db.query(
    `INSERT INTO weChat_feature_whitelist (feature_key, scope_type, scope_value, status, expire_at, created_at)
     VALUES (?, ?, ?, 1, ?, ?)
     ON DUPLICATE KEY UPDATE status = 1, expire_at = VALUES(expire_at)`,
    [key, scopeType, scopeValue, expireAt, nowText()]
  )
  const row = await db.one(
    'SELECT * FROM weChat_feature_whitelist WHERE feature_key = ? AND scope_type = ? AND scope_value = ?',
    [key, scopeType, scopeValue]
  )
  ok(res, {
    id: Number(row.id),
    scopeType: Number(row.scope_type),
    scopeValue: row.scope_value,
    status: Number(row.status),
    expireAt: row.expire_at || null
  })
}))

router.delete('/features/:key/whitelist/:id', asyncHandler(async (req, res) => {
  const result = await db.query(
    'DELETE FROM weChat_feature_whitelist WHERE id = ? AND feature_key = ?',
    [Number(req.params.id), String(req.params.key)]
  )
  if (!result.affectedRows) throw notFound('白名单记录不存在')
  ok(res, null)
}))

module.exports = router
