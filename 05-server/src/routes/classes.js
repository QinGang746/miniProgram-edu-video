const express = require('express')
const db = require('../db')
const { authRequired, requireTeacherActive } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, forbidden, notFound, pageParams, pageResult } = require('../utils/http')
const { nowText } = require('../utils/date')
const { inviteCode } = require('../utils/ids')
const { toClass } = require('../utils/serialize')

const router = express.Router()

async function getClassRow(id) {
  return db.one(
    `SELECT c.*, u.nickname AS teacher_name, u.avatar AS teacher_avatar,
            s.name AS subject_name, g.name AS grade_name
       FROM weChat_class c
       JOIN weChat_user u ON u.id = c.teacher_id
       LEFT JOIN weChat_subject s ON s.id = c.subject_id
       LEFT JOIN weChat_grade g ON g.grade = c.grade
      WHERE c.id = ?`,
    [id]
  )
}

async function getMembership(classId, userId) {
  return db.one(
    'SELECT * FROM weChat_class_member WHERE class_id = ? AND user_id = ? AND status = 1 LIMIT 1',
    [classId, userId]
  )
}

async function assertClassAccess(classId, user) {
  const row = await getClassRow(classId)
  if (!row) throw notFound('班级不存在')
  const teacher = Number(row.teacher_id) === Number(user.id)
  const admin = Number(user.role) === 9
  const member = await getMembership(row.id, user.id)
  if (!teacher && !admin && !member) throw forbidden('你不是该班级成员')
  return { row, teacher, admin, member }
}

async function recomputeMemberCount(conn, classId) {
  const [rows] = await conn.query(
    'SELECT COUNT(*) AS total FROM weChat_class_member WHERE class_id = ? AND status = 1',
    [classId]
  )
  const total = Number(rows[0].total || 0)
  await conn.query('UPDATE weChat_class SET member_count = ?, updated_at = ? WHERE id = ?', [total, nowText(), classId])
  return total
}

async function uniqueInviteCode(conn) {
  for (let i = 0; i < 20; i += 1) {
    const code = inviteCode()
    const [rows] = await conn.query('SELECT id FROM weChat_class WHERE invite_code = ? LIMIT 1', [code])
    if (!rows[0]) return code
  }
  throw new Error('生成邀请码失败')
}

router.get('/', authRequired, asyncHandler(async (req, res) => {
  let rows
  if (Number(req.user.role) === 9) {
    rows = await db.query(
      `SELECT c.*, u.nickname AS teacher_name, s.name AS subject_name, g.name AS grade_name,
              (SELECT COUNT(*) FROM weChat_homework h WHERE h.class_id = c.id AND h.status = 1) AS homework_count
         FROM weChat_class c JOIN weChat_user u ON u.id = c.teacher_id
         LEFT JOIN weChat_subject s ON s.id = c.subject_id
         LEFT JOIN weChat_grade g ON g.grade = c.grade
        ORDER BY c.created_at DESC`
    )
  } else if (Number(req.user.role) === 2) {
    rows = await db.query(
      `SELECT c.*, u.nickname AS teacher_name, s.name AS subject_name, g.name AS grade_name,
              (SELECT COUNT(*) FROM weChat_homework h WHERE h.class_id = c.id AND h.status = 1) AS homework_count
         FROM weChat_class c JOIN weChat_user u ON u.id = c.teacher_id
         LEFT JOIN weChat_subject s ON s.id = c.subject_id
         LEFT JOIN weChat_grade g ON g.grade = c.grade
        WHERE c.teacher_id = ?
        ORDER BY c.status DESC, c.created_at DESC`,
      [req.user.id]
    )
  } else {
    rows = await db.query(
      `SELECT c.*, u.nickname AS teacher_name, s.name AS subject_name, g.name AS grade_name,
              cm.joined_at,
              (SELECT COUNT(*) FROM weChat_homework h WHERE h.class_id = c.id AND h.status = 1) AS homework_count
         FROM weChat_class_member cm
         JOIN weChat_class c ON c.id = cm.class_id
         JOIN weChat_user u ON u.id = c.teacher_id
         LEFT JOIN weChat_subject s ON s.id = c.subject_id
         LEFT JOIN weChat_grade g ON g.grade = c.grade
        WHERE cm.user_id = ? AND cm.status = 1
        ORDER BY c.status DESC, cm.joined_at DESC`,
      [req.user.id]
    )
  }
  ok(res, rows.map(r => ({ ...toClass(r), joinedAt: r.joined_at || null })))
}))

router.post('/', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim()
  const grade = Number(req.body.grade)
  const subjectId = req.body.subjectId ? Number(req.body.subjectId) : null
  if (!name) throw badRequest('班级名称不能为空')
  if (!Number.isInteger(grade) || grade < 1 || grade > 12) throw badRequest('请选择 1-12 年级')
  if (Number(req.user.role) !== 9) {
    const grades = (await db.query('SELECT grade FROM weChat_teacher_grade WHERE teacher_id = ?', [req.user.id])).map(r => Number(r.grade))
    if (!grades.includes(grade)) throw forbidden('只能创建自己任教年级的班级')
  }
  if (subjectId) {
    const subject = await db.one(
      `SELECT s.id FROM weChat_subject s JOIN weChat_grade_subject gs ON gs.subject_id = s.id
        WHERE s.id = ? AND gs.grade = ? AND gs.status = 1`,
      [subjectId, grade]
    )
    if (!subject) throw badRequest('该年级未开设此学科')
  }

  const result = await db.transaction(async conn => {
    const code = await uniqueInviteCode(conn)
    const now = nowText()
    const [insert] = await conn.query(
      `INSERT INTO weChat_class
        (teacher_id, subject_id, grade, name, intro, notice, cover, invite_code, member_count, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`,
      [
        req.user.id, subjectId, grade, name.slice(0, 64),
        String(req.body.intro || '').slice(0, 255),
        String(req.body.notice || '').slice(0, 500),
        String(req.body.cover || '').slice(0, 500),
        code, now, now
      ]
    )
    return { id: insert.insertId, inviteCode: code }
  })
  ok(res, result)
}))

router.post('/join', authRequired, asyncHandler(async (req, res) => {
  if (Number(req.user.role) !== 1) throw forbidden('只有学生可以加入班级')
  const code = String(req.body.inviteCode || '').trim().toUpperCase()
  if (!/^[A-Z0-9]{6,8}$/.test(code)) throw badRequest('邀请码格式不正确')
  const row = await db.one('SELECT * FROM weChat_class WHERE invite_code = ? LIMIT 1', [code])
  if (!row) throw notFound('邀请码不存在')
  if (Number(row.status) !== 1) throw badRequest('班级已归档，不能加入')

  const existing = await db.one(
    'SELECT * FROM weChat_class_member WHERE class_id = ? AND user_id = ? LIMIT 1',
    [row.id, req.user.id]
  )
  if (existing && Number(existing.status) === 1) {
    return ok(res, { classId: Number(row.id), className: row.name, alreadyJoined: true })
  }
  await db.transaction(async conn => {
    const now = nowText()
    if (existing) {
      await conn.query(
        'UPDATE weChat_class_member SET status = 1, joined_at = ?, updated_at = ? WHERE id = ?',
        [now, now, existing.id]
      )
    } else {
      await conn.query(
        `INSERT INTO weChat_class_member (class_id, user_id, role, status, joined_at, created_at, updated_at)
         VALUES (?, ?, 1, 1, ?, ?, ?)`,
        [row.id, req.user.id, now, now, now]
      )
    }
    await recomputeMemberCount(conn, row.id)
  })
  ok(res, { classId: Number(row.id), className: row.name })
}))

router.get('/:id', authRequired, asyncHandler(async (req, res) => {
  const { row, teacher, admin, member } = await assertClassAccess(req.params.id, req.user)
  const homework = await db.one(
    'SELECT COUNT(*) AS total FROM weChat_homework WHERE class_id = ? AND status = 1',
    [row.id]
  )
  const data = {
    ...toClass(row),
    myRole: teacher ? 'teacher' : admin ? 'admin' : 'student',
    joinedAt: member ? member.joined_at : null,
    homeworkCount: Number(homework.total || 0)
  }
  if (teacher || admin) data.inviteCode = row.invite_code
  ok(res, data)
}))

router.put('/:id', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const row = await getClassRow(req.params.id)
  if (!row) throw notFound('班级不存在')
  if (Number(row.teacher_id) !== Number(req.user.id)) throw forbidden('只有群主可以修改班级')
  const fields = []
  const params = []
  for (const [key, column, max] of [['name', 'name', 64], ['intro', 'intro', 255], ['notice', 'notice', 500], ['cover', 'cover', 500]]) {
    if (req.body[key] !== undefined) {
      const value = String(req.body[key] || '').trim()
      if (key === 'name' && !value) throw badRequest('班级名称不能为空')
      fields.push(`${column} = ?`); params.push(value.slice(0, max))
    }
  }
  if (!fields.length) throw badRequest('没有可修改的字段')
  fields.push('updated_at = ?'); params.push(nowText(), row.id, req.user.id)
  await db.query(`UPDATE weChat_class SET ${fields.join(', ')} WHERE id = ? AND teacher_id = ?`, params)
  ok(res, toClass(await getClassRow(row.id)))
}))

router.delete('/:id', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const row = await getClassRow(req.params.id)
  if (!row) throw notFound('班级不存在')
  if (Number(row.teacher_id) !== Number(req.user.id)) throw forbidden('只有群主可以归档班级')
  await db.query('UPDATE weChat_class SET status = 0, updated_at = ? WHERE id = ?', [nowText(), row.id])
  ok(res, null)
}))

router.post('/:id/regenerate-code', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const row = await getClassRow(req.params.id)
  if (!row) throw notFound('班级不存在')
  if (Number(row.teacher_id) !== Number(req.user.id)) throw forbidden('只有群主可以重置邀请码')
  const code = await db.transaction(async conn => {
    const next = await uniqueInviteCode(conn)
    await conn.query('UPDATE weChat_class SET invite_code = ?, updated_at = ? WHERE id = ?', [next, nowText(), row.id])
    return next
  })
  ok(res, { inviteCode: code })
}))

router.get('/:id/members', authRequired, asyncHandler(async (req, res) => {
  const { row } = await assertClassAccess(req.params.id, req.user)
  const { page, pageSize, offset } = pageParams(req)
  const total = await db.one(
    'SELECT COUNT(*) AS total FROM weChat_class_member WHERE class_id = ? AND status = 1',
    [row.id]
  )
  const rows = await db.query(
    `SELECT cm.id, cm.joined_at, u.id AS user_id, u.nickname, u.avatar, u.grade
       FROM weChat_class_member cm
       JOIN weChat_user u ON u.id = cm.user_id
      WHERE cm.class_id = ? AND cm.status = 1
      ORDER BY cm.joined_at ASC, cm.id ASC
      LIMIT ? OFFSET ?`,
    [row.id, pageSize, offset]
  )
  ok(res, pageResult(rows.map(r => ({
    id: Number(r.user_id),
    memberId: Number(r.id),
    nickname: r.nickname || '',
    avatar: r.avatar || '',
    grade: r.grade == null ? null : Number(r.grade),
    joinedAt: r.joined_at
  })), page, pageSize, Number(total.total)))
}))

router.delete('/:id/members/:uid', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const row = await getClassRow(req.params.id)
  if (!row) throw notFound('班级不存在')
  if (Number(row.teacher_id) !== Number(req.user.id)) throw forbidden('只有群主可以移除成员')
  const member = await db.one(
    'SELECT * FROM weChat_class_member WHERE class_id = ? AND user_id = ? AND status = 1',
    [row.id, Number(req.params.uid)]
  )
  if (!member) throw notFound('成员不存在')
  await db.transaction(async conn => {
    await conn.query('UPDATE weChat_class_member SET status = 0, updated_at = ? WHERE id = ?', [nowText(), member.id])
    await recomputeMemberCount(conn, row.id)
  })
  ok(res, null)
}))

module.exports = router
