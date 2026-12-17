const express = require('express')
const db = require('../db')
const { authRequired } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, pageParams, pageResult, notFound } = require('../utils/http')
const { nowText } = require('../utils/date')
const { toUser } = require('../utils/serialize')

const router = express.Router()

function normalizePhone(value) {
  let phone = String(value == null ? '' : value).replace(/[\s-]/g, '')
  if (/^\+?86\d{11}$/.test(phone)) phone = phone.replace(/^\+?86/, '')
  return phone
}

router.get('/me', authRequired, asyncHandler(async (req, res) => {
  const data = { user: toUser(req.user) }
  if (Number(req.user.role) === 2) {
    const rows = await db.query('SELECT grade FROM weChat_teacher_grade WHERE teacher_id = ? ORDER BY grade', [req.user.id])
    data.teacherGrades = rows.map(r => Number(r.grade))
  }
  ok(res, data)
}))

router.put('/me', authRequired, asyncHandler(async (req, res) => {
  const fields = []
  const params = []
  if (req.body.nickname !== undefined) {
    const nickname = String(req.body.nickname || '').trim()
    if (!nickname) throw badRequest('昵称不能为空')
    fields.push('nickname = ?')
    params.push(nickname.slice(0, 64))
  }
  if (req.body.avatar !== undefined) {
    fields.push('avatar = ?')
    params.push(String(req.body.avatar || '').slice(0, 500))
  }
  if (req.body.bio !== undefined) {
    fields.push('bio = ?')
    params.push(String(req.body.bio || '').slice(0, 255))
  }
  if (req.body.phone !== undefined) {
    const raw = String(req.body.phone == null ? '' : req.body.phone).trim()
    const phone = raw ? normalizePhone(raw) : ''
    if (phone && !/^1[3-9]\d{9}$/.test(phone)) throw badRequest('手机号格式不正确')
    // 手机号允许重复绑定；手动修改后 phone_verified 重置为 0
    fields.push('phone = ?', 'phone_verified = 0')
    params.push(phone)
  }
  if (!fields.length) throw badRequest('没有可修改的字段')
  fields.push('updated_at = ?')
  params.push(nowText(), req.user.id)
  await db.query(`UPDATE weChat_user SET ${fields.join(', ')} WHERE id = ?`, params)
  const fresh = await db.one('SELECT * FROM weChat_user WHERE id = ?', [req.user.id])
  ok(res, { user: toUser(fresh) })
}))

router.get('/learning-history', authRequired, asyncHandler(async (req, res) => {
  const { page, pageSize, offset } = pageParams(req)
  const totalRow = await db.one('SELECT COUNT(*) AS total FROM weChat_learning_record WHERE user_id = ?', [req.user.id])
  const rows = await db.query(
    `SELECT r.id, r.progress, r.duration, r.finished, r.updated_at,
            v.id AS video_id, v.title, v.cover_url, v.duration AS video_duration,
            c.title AS course_title, u.nickname AS teacher_name
       FROM weChat_learning_record r
       JOIN weChat_video v ON v.id = r.video_id
       LEFT JOIN weChat_course c ON c.id = v.course_id
       LEFT JOIN weChat_user u ON u.id = v.teacher_id
      WHERE r.user_id = ?
      ORDER BY r.updated_at DESC
      LIMIT ? OFFSET ?`,
    [req.user.id, pageSize, offset]
  )
  ok(res, pageResult(rows.map(row => ({
    id: Number(row.id),
    videoId: Number(row.video_id),
    title: row.title,
    coverUrl: row.cover_url || '',
    courseTitle: row.course_title || '',
    teacherName: row.teacher_name || '',
    progress: Number(row.progress || 0),
    duration: Number(row.duration || row.video_duration || 0),
    percent: row.duration ? Math.min(100, Math.round(Number(row.progress) / Number(row.duration) * 100)) : 0,
    finished: Number(row.finished) === 1,
    updatedAt: row.updated_at
  })), page, pageSize, Number(totalRow.total)))
}))

router.put('/grade', authRequired, asyncHandler(async (req, res) => {
  if (Number(req.user.role) !== 1) throw badRequest('只有学生可以修改当前年级')
  const grade = Number(req.body.grade)
  if (!Number.isInteger(grade) || grade < 1 || grade > 12) throw badRequest('年级必须是 1-12')
  const gradeRow = await db.one('SELECT grade FROM weChat_grade WHERE grade = ?', [grade])
  if (!gradeRow) throw notFound('年级不存在')
  await db.transaction(async conn => {
    await conn.query(
      'INSERT INTO weChat_grade_change_log (user_id, from_grade, to_grade, created_at) VALUES (?, ?, ?, ?)',
      [req.user.id, req.user.grade == null ? null : Number(req.user.grade), grade, nowText()]
    )
    await conn.query('UPDATE weChat_user SET grade = ?, updated_at = ? WHERE id = ?', [grade, nowText(), req.user.id])
  })
  ok(res, { grade })
}))

module.exports = router
