const express = require('express')
const db = require('../db')
const { authRequired, requireTeacherActive } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, forbidden, notFound, pageParams, pageResult, ApiError } = require('../utils/http')
const { nowText, toDate } = require('../utils/date')
const { toHomework, toSubmission, jsonArray } = require('../utils/serialize')

const router = express.Router()

const HOMEWORK_SELECT = `SELECT h.*, c.name AS class_name, u.nickname AS teacher_name,
                                s.name AS subject_name, c.member_count
                           FROM weChat_homework h
                           JOIN weChat_class c ON c.id = h.class_id
                           JOIN weChat_user u ON u.id = h.teacher_id
                           JOIN weChat_subject s ON s.id = h.subject_id`

async function getHomework(id) {
  return db.one(`${HOMEWORK_SELECT} WHERE h.id = ?`, [id])
}

async function getClass(id) {
  return db.one('SELECT * FROM weChat_class WHERE id = ?', [id])
}

async function isMember(classId, userId) {
  const row = await db.one(
    'SELECT id FROM weChat_class_member WHERE class_id = ? AND user_id = ? AND status = 1 LIMIT 1',
    [classId, userId]
  )
  return !!row
}

async function assertHomeworkAccess(homework, user) {
  const cls = await getClass(homework.class_id)
  if (!cls) throw notFound('班级不存在')
  const teacher = Number(cls.teacher_id) === Number(user.id)
  const admin = Number(user.role) === 9
  const member = await isMember(cls.id, user.id)
  if (!teacher && !admin && !member) throw forbidden('你不是该班级成员')
  return { cls, teacher, admin, member }
}

function deadlineText(value) {
  if (!value) return null
  const date = toDate(value)
  if (!date) throw badRequest('截止时间格式不正确')
  return nowText(date)
}

router.get('/', authRequired, asyncHandler(async (req, res) => {
  const { page, pageSize, offset } = pageParams(req)
  const where = []
  const params = []
  let totalSql
  let listSql

  if (Number(req.user.role) === 2) {
    where.push('h.teacher_id = ?')
    params.push(req.user.id)
    if (req.query.classId) { where.push('h.class_id = ?'); params.push(Number(req.query.classId)) }
    if (req.query.status !== undefined && req.query.status !== '') { where.push('h.status = ?'); params.push(Number(req.query.status)) }
    totalSql = `SELECT COUNT(*) AS total FROM weChat_homework h WHERE ${where.join(' AND ')}`
    listSql = `${HOMEWORK_SELECT}
                WHERE ${where.join(' AND ')}
                ORDER BY h.created_at DESC LIMIT ? OFFSET ?`
  } else if (Number(req.user.role) === 9) {
    if (req.query.classId) { where.push('h.class_id = ?'); params.push(Number(req.query.classId)) }
    if (req.query.status !== undefined && req.query.status !== '') { where.push('h.status = ?'); params.push(Number(req.query.status)) }
    totalSql = `SELECT COUNT(*) AS total FROM weChat_homework h ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`
    listSql = `${HOMEWORK_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
                ORDER BY h.created_at DESC LIMIT ? OFFSET ?`
  } else {
    where.push('h.status = 1')
    where.push(`h.class_id IN (SELECT class_id FROM weChat_class_member WHERE user_id = ? AND status = 1)`)
    params.push(req.user.id)
    if (req.query.classId) { where.push('h.class_id = ?'); params.push(Number(req.query.classId)) }
    totalSql = `SELECT COUNT(*) AS total FROM weChat_homework h WHERE ${where.join(' AND ')}`
    listSql = `SELECT h.*, c.name AS class_name, u.nickname AS teacher_name, s.name AS subject_name,
                      c.member_count, sub.status AS my_status, sub.score AS my_score
                 FROM weChat_homework h
                 JOIN weChat_class c ON c.id = h.class_id
                 JOIN weChat_user u ON u.id = h.teacher_id
                 JOIN weChat_subject s ON s.id = h.subject_id
                 LEFT JOIN weChat_homework_submit sub ON sub.homework_id = h.id AND sub.student_id = ?
                WHERE ${where.join(' AND ')}
                ORDER BY h.created_at DESC LIMIT ? OFFSET ?`
  }

  const total = await db.one(totalSql, Number(req.user.role) === 1 ? [req.user.id, ...params.slice(1)] : params)
  let rows
  if (Number(req.user.role) === 1) {
    rows = await db.query(listSql, [req.user.id, ...params, pageSize, offset])
  } else {
    rows = await db.query(listSql, [...params, pageSize, offset])
  }
  let list = rows.map(r => {
    const item = toHomework(r)
    if (Number(req.user.role) === 1) {
      item.myStatus = r.my_status == null ? null : Number(r.my_status)
      item.myScore = r.my_score == null ? null : Number(r.my_score)
    } else {
      item.totalCount = Number(r.member_count || 0)
    }
    return item
  })
  if (Number(req.user.role) !== 1 && rows.length) {
    const ids = rows.map(r => Number(r.id))
    const stats = await db.query(
      `SELECT homework_id, COUNT(*) AS submitted,
              SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS pending
         FROM weChat_homework_submit WHERE homework_id IN (?) GROUP BY homework_id`,
      [ids]
    )
    const map = {}
    stats.forEach(s => { map[Number(s.homework_id)] = s })
    list = list.map(item => {
      const s = map[item.id]
      const submitted = s ? Number(s.submitted) : 0
      item.submittedCount = submitted
      item.pendingCount = s ? Number(s.pending || 0) : 0
      item.totalCount = Number(item.totalCount || submitted)
      return item
    })
  }
  ok(res, pageResult(list, page, pageSize, Number(total.total)))
}))

router.post('/', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const classId = Number(req.body.classId)
  const title = String(req.body.title || '').trim()
  const content = String(req.body.content || '').trim()
  const status = req.body.status === undefined ? 1 : Number(req.body.status)
  if (!Number.isInteger(classId)) throw badRequest('classId 不能为空')
  if (!title) throw badRequest('作业标题不能为空')
  if (![0, 1].includes(status)) throw badRequest('status 只能是 0/1')
  const cls = await getClass(classId)
  if (!cls) throw notFound('班级不存在')
  if (Number(cls.teacher_id) !== Number(req.user.id)) throw forbidden('只能给自己的班级布置作业')
  if (Number(cls.status) !== 1) throw badRequest('班级已归档')
  let subjectId = req.body.subjectId ? Number(req.body.subjectId) : Number(cls.subject_id)
  if (!subjectId) {
    const fallback = await db.one(
      `SELECT gs.subject_id FROM weChat_grade_subject gs JOIN weChat_subject s ON s.id = gs.subject_id
        WHERE gs.grade = ? AND gs.status = 1 AND s.status = 1 ORDER BY gs.sort ASC LIMIT 1`,
      [cls.grade]
    )
    subjectId = fallback ? Number(fallback.subject_id) : 0
  }
  if (!subjectId) throw badRequest('请选择学科')
  const subject = await db.one(
    `SELECT s.id FROM weChat_subject s JOIN weChat_grade_subject gs ON gs.subject_id = s.id
      WHERE s.id = ? AND gs.grade = ? AND s.status = 1 AND gs.status = 1`,
    [subjectId, cls.grade]
  )
  if (!subject) throw badRequest('该年级未开设此学科')
  let courseId = req.body.courseId ? Number(req.body.courseId) : null
  if (courseId) {
    const course = await db.one('SELECT * FROM weChat_course WHERE id = ?', [courseId])
    if (!course) throw notFound('课程不存在')
    if (Number(course.teacher_id) !== Number(req.user.id)) throw forbidden('只能关联自己的课程')
    if (Number(course.grade) !== Number(cls.grade)) throw badRequest('课程年级与班级不一致')
  }
  const attachments = Array.isArray(req.body.attachments) ? req.body.attachments.slice(0, 9) : []
  const deadline = deadlineText(req.body.deadline)
  const now = nowText()
  const result = await db.query(
    `INSERT INTO weChat_homework
      (class_id, teacher_id, subject_id, course_id, title, content, attachments, deadline, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      classId, req.user.id, subjectId, courseId,
      title.slice(0, 100), content, JSON.stringify(attachments), deadline, status, now, now
    ]
  )
  ok(res, toHomework(await getHomework(result.insertId)))
}))

router.get('/:id', authRequired, asyncHandler(async (req, res) => {
  const homework = await getHomework(Number(req.params.id))
  if (!homework) throw notFound('作业不存在')
  const { teacher, admin, member, cls } = await assertHomeworkAccess(homework, req.user)
  const data = toHomework(homework)
  data.canManage = teacher || admin
  data.myRole = teacher ? 'teacher' : admin ? 'admin' : 'student'
  const deadlineDate = homework.deadline ? toDate(homework.deadline) : null
  data.deadlinePassed = !!deadlineDate && deadlineDate.getTime() < Date.now()

  if (teacher || admin) {
    const stat = await db.one(
      `SELECT COUNT(*) AS submitted, SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS pending
         FROM weChat_homework_submit WHERE homework_id = ?`,
      [homework.id]
    )
    data.submittedCount = Number(stat.submitted || 0)
    data.pendingCount = Number(stat.pending || 0)
    data.totalCount = Number(cls.member_count || 0)
  } else if (member) {
    const sub = await db.one(
      'SELECT * FROM weChat_homework_submit WHERE homework_id = ? AND student_id = ?',
      [homework.id, req.user.id]
    )
    data.mySubmission = sub ? toSubmission(sub) : null
    data.myStatus = sub ? Number(sub.status) : null
  }
  if (!teacher && !admin && Number(homework.status) === 0) throw notFound('作业不存在')
  ok(res, data)
}))

router.put('/:id', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const homework = await getHomework(Number(req.params.id))
  if (!homework) throw notFound('作业不存在')
  if (Number(homework.teacher_id) !== Number(req.user.id)) throw forbidden('只能修改自己的作业')
  const fields = []
  const params = []
  for (const [key, column, max] of [['title', 'title', 100], ['content', 'content', 5000]]) {
    if (req.body[key] !== undefined) {
      const value = String(req.body[key] || '').trim()
      if (key === 'title' && !value) throw badRequest('标题不能为空')
      fields.push(`${column} = ?`); params.push(value.slice(0, max))
    }
  }
  if (req.body.attachments !== undefined) {
    fields.push('attachments = ?'); params.push(JSON.stringify(Array.isArray(req.body.attachments) ? req.body.attachments.slice(0, 9) : []))
  }
  if (req.body.deadline !== undefined) {
    fields.push('deadline = ?'); params.push(deadlineText(req.body.deadline))
  }
  if (req.body.status !== undefined) {
    if (![0, 1, 2].includes(Number(req.body.status))) throw badRequest('status 只能是 0/1/2')
    fields.push('status = ?'); params.push(Number(req.body.status))
  }
  if (!fields.length) throw badRequest('没有可修改的字段')
  fields.push('updated_at = ?'); params.push(nowText(), homework.id, req.user.id)
  await db.query(`UPDATE weChat_homework SET ${fields.join(', ')} WHERE id = ? AND teacher_id = ?`, params)
  ok(res, toHomework(await getHomework(homework.id)))
}))

router.delete('/:id', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const homework = await getHomework(Number(req.params.id))
  if (!homework) throw notFound('作业不存在')
  if (Number(homework.teacher_id) !== Number(req.user.id)) throw forbidden('只能删除自己的作业')
  const count = await db.one('SELECT COUNT(*) AS total FROM weChat_homework_submit WHERE homework_id = ?', [homework.id])
  if (Number(count.total) > 0) throw badRequest('已有学生提交，不能删除，请改为关闭')
  await db.query('DELETE FROM weChat_homework WHERE id = ? AND teacher_id = ?', [homework.id, req.user.id])
  ok(res, null)
}))

router.post('/:id/submit', authRequired, asyncHandler(async (req, res) => {
  if (Number(req.user.role) !== 1) throw forbidden('只有学生可以提交作业')
  const homework = await getHomework(Number(req.params.id))
  if (!homework) throw notFound('作业不存在')
  if (Number(homework.status) !== 1) throw new ApiError(3001, '作业已关闭')
  if (!(await isMember(homework.class_id, req.user.id))) throw forbidden('你不是该班级成员')
  const submitDeadline = homework.deadline ? toDate(homework.deadline) : null
  if (submitDeadline && submitDeadline.getTime() < Date.now()) throw new ApiError(3001, '作业已截止')
  const content = String(req.body.content || '').trim()
  const images = Array.isArray(req.body.images) ? req.body.images.slice(0, 9) : []
  if (!content && !images.length) throw badRequest('请填写答案或上传图片')
  const existing = await db.one(
    'SELECT * FROM weChat_homework_submit WHERE homework_id = ? AND student_id = ?',
    [homework.id, req.user.id]
  )
  if (existing && Number(existing.status) === 1) throw new ApiError(3002, '作业已批改，不能重复提交')
  const now = nowText()
  await db.query(
    `INSERT INTO weChat_homework_submit
      (homework_id, student_id, content, images, video_url, status, submitted_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, '', 0, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       content = VALUES(content), images = VALUES(images), video_url = VALUES(video_url),
       status = 0, score = NULL, comment = '', submitted_at = VALUES(submitted_at), updated_at = VALUES(updated_at)`,
    [homework.id, req.user.id, content, JSON.stringify(images), now, now, now]
  )
  const row = await db.one(
    'SELECT * FROM weChat_homework_submit WHERE homework_id = ? AND student_id = ?',
    [homework.id, req.user.id]
  )
  ok(res, toSubmission(row))
}))

router.get('/:id/submissions', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const homework = await getHomework(Number(req.params.id))
  if (!homework) throw notFound('作业不存在')
  if (Number(homework.teacher_id) !== Number(req.user.id)) throw forbidden('只能查看自己作业的提交')
  const { page, pageSize, offset } = pageParams(req)
  const where = ['s.homework_id = ?']
  const params = [homework.id]
  if (req.query.status !== undefined && req.query.status !== '') {
    where.push('s.status = ?'); params.push(Number(req.query.status))
  }
  const total = await db.one(`SELECT COUNT(*) AS total FROM weChat_homework_submit s WHERE ${where.join(' AND ')}`, params)
  const rows = await db.query(
    `SELECT s.*, u.nickname AS student_name, u.avatar AS student_avatar
       FROM weChat_homework_submit s JOIN weChat_user u ON u.id = s.student_id
      WHERE ${where.join(' AND ')}
      ORDER BY s.submitted_at ASC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  )
  ok(res, pageResult(rows.map(toSubmission), page, pageSize, Number(total.total)))
}))

router.get('/submissions/:sid', authRequired, asyncHandler(async (req, res) => {
  const row = await db.one(
    `SELECT s.*, u.nickname AS student_name, u.avatar AS student_avatar, h.teacher_id
       FROM weChat_homework_submit s
       JOIN weChat_user u ON u.id = s.student_id
       JOIN weChat_homework h ON h.id = s.homework_id
      WHERE s.id = ?`,
    [Number(req.params.sid)]
  )
  if (!row) throw notFound('提交不存在')
  const isTeacher = Number(row.teacher_id) === Number(req.user.id)
  const isStudent = Number(row.student_id) === Number(req.user.id)
  if (!isTeacher && !isStudent && Number(req.user.role) !== 9) throw forbidden('无权限查看')
  ok(res, toSubmission(row))
}))

router.post('/submissions/:sid/grade', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const row = await db.one(
    `SELECT s.*, h.teacher_id FROM weChat_homework_submit s
       JOIN weChat_homework h ON h.id = s.homework_id WHERE s.id = ?`,
    [Number(req.params.sid)]
  )
  if (!row) throw notFound('提交不存在')
  if (Number(row.teacher_id) !== Number(req.user.id)) throw forbidden('只能批改自己作业的提交')
  const score = Number(req.body.score)
  if (!Number.isFinite(score) || score < 0 || score > 100) throw badRequest('分数必须在 0-100')
  const comment = String(req.body.comment || '').trim()
  const now = nowText()
  await db.query(
    'UPDATE weChat_homework_submit SET score = ?, comment = ?, status = 1, graded_at = ?, updated_at = ? WHERE id = ?',
    [score, comment, now, now, row.id]
  )
  const fresh = await db.one(
    `SELECT s.*, u.nickname AS student_name, u.avatar AS student_avatar
       FROM weChat_homework_submit s JOIN weChat_user u ON u.id = s.student_id WHERE s.id = ?`,
    [row.id]
  )
  ok(res, toSubmission(fresh))
}))

module.exports = router
