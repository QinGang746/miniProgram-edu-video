const express = require('express')
const db = require('../db')
const { authRequired, requireTeacherActive } = require('../middleware/auth')
const { asyncHandler, ok, forbidden, badRequest, notFound } = require('../utils/http')
const { toVideo, toCourse } = require('../utils/serialize')

const router = express.Router()

router.get('/stats', authRequired, asyncHandler(async (req, res) => {
  const role = Number(req.user.role)
  if (role !== 2 && role !== 9) throw forbidden('仅老师/管理员可查看')
  if (role === 2 && Number(req.user.audit_status) !== 2) {
    return ok(res, { videoCount: 0, onlineVideoCount: 0, classCount: 0, homeworkCount: 0, pendingGrade: 0, studentCount: 0 })
  }
  const videos = await db.one('SELECT COUNT(*) AS total, SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS online FROM weChat_video WHERE teacher_id = ? AND status <> 3', [req.user.id])
  const classes = await db.one('SELECT COUNT(*) AS total FROM weChat_class WHERE teacher_id = ? AND status = 1', [req.user.id])
  const homework = await db.one('SELECT COUNT(*) AS total FROM weChat_homework WHERE teacher_id = ?', [req.user.id])
  const pending = await db.one(
    `SELECT COUNT(*) AS total FROM weChat_homework_submit s
       JOIN weChat_homework h ON h.id = s.homework_id
      WHERE h.teacher_id = ? AND s.status = 0`,
    [req.user.id]
  )
  const students = await db.one(
    `SELECT COUNT(DISTINCT cm.user_id) AS total
       FROM weChat_class_member cm JOIN weChat_class c ON c.id = cm.class_id
      WHERE c.teacher_id = ? AND c.status = 1 AND cm.status = 1`,
    [req.user.id]
  )
  ok(res, {
    videoCount: Number(videos.total || 0),
    onlineVideoCount: Number(videos.online || 0),
    classCount: Number(classes.total || 0),
    homeworkCount: Number(homework.total || 0),
    pendingGrade: Number(pending.total || 0),
    studentCount: Number(students.total || 0)
  })
}))

router.get('/videos', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const where = ['v.teacher_id = ?', 'v.status <> 3']
  const params = [req.user.id]
  if (req.query.status !== undefined && req.query.status !== '') {
    where.push('v.status = ?'); params.push(Number(req.query.status))
  }
  if (req.query.courseId) { where.push('v.course_id = ?'); params.push(Number(req.query.courseId)) }
  const rows = await db.query(
    `SELECT v.*, c.title AS course_title, s.name AS subject_name, s.code AS subject_code,
            u.nickname AS teacher_name, g.name AS grade_name
       FROM weChat_video v
       JOIN weChat_course c ON c.id = v.course_id
       JOIN weChat_subject s ON s.id = v.subject_id
       JOIN weChat_user u ON u.id = v.teacher_id
       LEFT JOIN weChat_grade g ON g.grade = v.grade
      WHERE ${where.join(' AND ')}
      ORDER BY v.created_at DESC, v.id DESC`,
    params
  )
  ok(res, rows.map(toVideo))
}))

router.get('/courses', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const where = ['c.teacher_id = ?']
  const params = [req.user.id]
  if (req.query.status !== undefined && req.query.status !== '') {
    where.push('c.status = ?'); params.push(Number(req.query.status))
  }
  const rows = await db.query(
    `SELECT c.*, s.name AS subject_name, u.nickname AS teacher_name,
            (SELECT COUNT(*) FROM weChat_video v WHERE v.course_id = c.id AND v.status <> 3) AS video_count
       FROM weChat_course c JOIN weChat_subject s ON s.id = c.subject_id
       JOIN weChat_user u ON u.id = c.teacher_id
      WHERE ${where.join(' AND ')}
      ORDER BY c.created_at DESC`,
    params
  )
  ok(res, rows.map(toCourse))
}))

router.get('/grades', authRequired, asyncHandler(async (req, res) => {
  if (![2, 9].includes(Number(req.user.role))) throw forbidden('仅老师/管理员可查看')
  const rows = await db.query('SELECT grade FROM weChat_teacher_grade WHERE teacher_id = ? ORDER BY grade', [req.user.id])
  ok(res, rows.map(r => Number(r.grade)))
}))

router.put('/grades', authRequired, asyncHandler(async (req, res) => {
  if (![2, 9].includes(Number(req.user.role))) throw forbidden('仅老师/管理员可修改')
  const targetId = Number(req.user.role) === 9 && req.body.teacherId ? Number(req.body.teacherId) : Number(req.user.id)
  if (Number(req.user.role) !== 9 && targetId !== Number(req.user.id)) throw forbidden('只能修改自己的任教年级')
  const target = await db.one('SELECT id, role FROM weChat_user WHERE id = ?', [targetId])
  if (!target || Number(target.role) !== 2) throw notFound('老师不存在')
  const grades = Array.isArray(req.body.grades)
    ? [...new Set(req.body.grades.map(Number).filter(g => Number.isInteger(g) && g >= 1 && g <= 12))]
    : []
  if (!grades.length) throw badRequest('请选择至少一个年级')
  await db.transaction(async conn => {
    await conn.query('DELETE FROM weChat_teacher_grade WHERE teacher_id = ?', [targetId])
    for (const grade of grades) {
      await conn.query(
        'INSERT INTO weChat_teacher_grade (teacher_id, grade, created_at) VALUES (?, ?, ?)',
        [targetId, grade, require('../utils/date').nowText()]
      )
    }
  })
  ok(res, { teacherId: targetId, grades })
}))

module.exports = router
