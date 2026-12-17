const express = require('express')
const db = require('../db')
const access = require('../services/access')
const { authRequired, optionalAuth, requireTeacherActive } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, forbidden, notFound } = require('../utils/http')
const { nowText } = require('../utils/date')
const { toCourse, toVideo } = require('../utils/serialize')

const router = express.Router()

async function teacherGrades(userId) {
  const rows = await db.query('SELECT grade FROM weChat_teacher_grade WHERE teacher_id = ?', [userId])
  return rows.map(r => Number(r.grade))
}

async function ensureCourseOwner(id, user) {
  const course = await db.one('SELECT * FROM weChat_course WHERE id = ?', [id])
  if (!course) throw notFound('课程不存在')
  if (Number(course.teacher_id) !== Number(user.id)) throw forbidden('只能操作自己的课程')
  return course
}

router.get('/', asyncHandler(async (req, res) => {
  const where = ['c.status = 1']
  const params = []
  if (req.query.grade) { where.push('c.grade = ?'); params.push(Number(req.query.grade)) }
  if (req.query.subjectId) { where.push('c.subject_id = ?'); params.push(Number(req.query.subjectId)) }
  if (req.query.teacherId) { where.push('c.teacher_id = ?'); params.push(Number(req.query.teacherId)) }
  if (req.query.keyword) { where.push('c.title LIKE ?'); params.push(`%${String(req.query.keyword).slice(0, 50)}%`) }
  const rows = await db.query(
    `SELECT c.*, s.name AS subject_name, u.nickname AS teacher_name,
            (SELECT COUNT(*) FROM weChat_video v WHERE v.course_id = c.id AND v.status = 1) AS video_count
       FROM weChat_course c
       JOIN weChat_subject s ON s.id = c.subject_id
       JOIN weChat_user u ON u.id = c.teacher_id
      WHERE ${where.join(' AND ')}
      ORDER BY c.sort ASC, c.created_at DESC
      LIMIT 100`,
    params
  )
  ok(res, rows.map(toCourse))
}))

router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
  const row = await db.one(
    `SELECT c.*, s.name AS subject_name, u.nickname AS teacher_name,
            (SELECT COUNT(*) FROM weChat_video v WHERE v.course_id = c.id AND v.status = 1) AS video_count
       FROM weChat_course c
       JOIN weChat_subject s ON s.id = c.subject_id
       JOIN weChat_user u ON u.id = c.teacher_id
      WHERE c.id = ?`,
    [Number(req.params.id)]
  )
  if (!row) throw notFound('课程不存在')
  if (Number(row.status) !== 1 && !(req.user && (Number(req.user.role) === 9 || Number(req.user.id) === Number(row.teacher_id)))) {
    throw notFound('课程已下架')
  }
  const videoRows = await db.query(
    `SELECT v.*, c.title AS course_title, s.name AS subject_name, s.code AS subject_code,
            u.nickname AS teacher_name, g.name AS grade_name
       FROM weChat_video v
       JOIN weChat_course c ON c.id = v.course_id
       JOIN weChat_subject s ON s.id = v.subject_id
       JOIN weChat_user u ON u.id = v.teacher_id
       LEFT JOIN weChat_grade g ON g.grade = v.grade
      WHERE v.course_id = ? AND v.status = 1
      ORDER BY v.sort ASC, v.id ASC`,
    [row.id]
  )
  let videos
  if (req.user) {
    videos = await access.decorateVideos(req.user, videoRows)
    videos.forEach(v => { delete v.videoUrl })
  } else {
    videos = videoRows.map(r => {
      const video = toVideo(r)
      delete video.videoUrl
      return video
    })
  }
  ok(res, { course: toCourse(row), videos })
}))

router.post('/', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const subjectId = Number(req.body.subjectId)
  const grade = Number(req.body.grade)
  const title = String(req.body.title || '').trim()
  if (!Number.isInteger(subjectId) || !Number.isInteger(grade)) throw badRequest('subjectId/grade 必填')
  if (grade < 1 || grade > 12) throw badRequest('年级必须是 1-12')
  if (!title) throw badRequest('课程标题不能为空')
  const grades = await teacherGrades(req.user.id)
  // 管理员不受任教年级限制，可为自己创建任意年级课程
  if (Number(req.user.role) !== 9 && !grades.includes(grade)) throw forbidden('只能为自己任教的年级创建课程')
  const subject = await db.one(
    `SELECT s.id FROM weChat_subject s
      JOIN weChat_grade_subject gs ON gs.subject_id = s.id
     WHERE s.id = ? AND gs.grade = ? AND s.status = 1 AND gs.status = 1`,
    [subjectId, grade]
  )
  if (!subject) throw badRequest('该年级未开设此学科')
  const now = nowText()
  const result = await db.query(
    `INSERT INTO weChat_course (subject_id, teacher_id, grade, title, cover, intro, sort, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    [subjectId, req.user.id, grade, title.slice(0, 100), String(req.body.cover || ''), String(req.body.intro || ''), Number(req.body.sort) || 0, now, now]
  )
  const row = await db.one(
    `SELECT c.*, s.name AS subject_name, u.nickname AS teacher_name, 0 AS video_count
       FROM weChat_course c JOIN weChat_subject s ON s.id = c.subject_id
       JOIN weChat_user u ON u.id = c.teacher_id WHERE c.id = ?`,
    [result.insertId]
  )
  ok(res, toCourse(row))
}))

router.put('/:id', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const course = await ensureCourseOwner(req.params.id, req.user)
  const fields = []
  const params = []
  for (const [key, column, max] of [['title', 'title', 100], ['intro', 'intro', 2000], ['cover', 'cover', 500]]) {
    if (req.body[key] !== undefined) {
      fields.push(`${column} = ?`)
      params.push(String(req.body[key] || '').slice(0, max))
    }
  }
  if (req.body.sort !== undefined) { fields.push('sort = ?'); params.push(Number(req.body.sort) || 0) }
  if (req.body.status !== undefined) {
    if (![0, 1].includes(Number(req.body.status))) throw badRequest('status 只能是 0/1')
    fields.push('status = ?'); params.push(Number(req.body.status))
  }
  if (!fields.length) throw badRequest('没有可修改的字段')
  fields.push('updated_at = ?'); params.push(nowText(), course.id)
  await db.query(`UPDATE weChat_course SET ${fields.join(', ')} WHERE id = ? AND teacher_id = ?`, [...params, req.user.id])
  const row = await db.one(
    `SELECT c.*, s.name AS subject_name, u.nickname AS teacher_name,
            (SELECT COUNT(*) FROM weChat_video v WHERE v.course_id = c.id AND v.status = 1) AS video_count
       FROM weChat_course c JOIN weChat_subject s ON s.id = c.subject_id
       JOIN weChat_user u ON u.id = c.teacher_id WHERE c.id = ?`,
    [course.id]
  )
  ok(res, toCourse(row))
}))

router.delete('/:id', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const course = await ensureCourseOwner(req.params.id, req.user)
  const count = await db.one('SELECT COUNT(*) AS total FROM weChat_video WHERE course_id = ? AND status <> 3', [course.id])
  if (Number(count.total) > 0) throw badRequest('该课程下仍有视频，不能删除')
  await db.query('DELETE FROM weChat_course WHERE id = ? AND teacher_id = ?', [course.id, req.user.id])
  ok(res, null)
}))

module.exports = router
