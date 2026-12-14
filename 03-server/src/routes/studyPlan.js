const express = require('express')
const db = require('../db')
const { authRequired } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, forbidden, notFound } = require('../utils/http')
const { nowText, formatDate } = require('../utils/date')

const router = express.Router()

function toPlan(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    subjectId: row.subject_id == null ? null : Number(row.subject_id),
    subjectName: row.subject_name || '',
    grade: Number(row.grade),
    targetScore: Number(row.target_score),
    targetDate: row.target_date ? formatDate(row.target_date) : null,
    dailyMinutes: Number(row.daily_minutes),
    weeklyVideos: Number(row.weekly_videos),
    status: Number(row.status)
  }
}

async function progress(userId, plan) {
  const scoreRow = await db.one(
    'SELECT AVG(score) AS avg_score FROM weChat_homework_submit WHERE student_id = ? AND status = 1 AND score IS NOT NULL',
    [userId]
  )
  const weekly = await db.one(
    `SELECT COUNT(*) AS videos, COALESCE(SUM(progress), 0) AS seconds
       FROM weChat_learning_record
      WHERE user_id = ? AND updated_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
    [userId]
  )
  const currentScore = scoreRow && scoreRow.avg_score != null ? Number(Number(scoreRow.avg_score).toFixed(1)) : 0
  const weeklyVideosDone = Number(weekly.videos || 0)
  const weeklyMinutes = Math.floor(Number(weekly.seconds || 0) / 60)
  return {
    currentScore,
    targetScore: plan ? Number(plan.target_score) : 0,
    scorePercent: plan && Number(plan.target_score) > 0 ? Math.min(100, Math.round(currentScore / Number(plan.target_score) * 100)) : 0,
    weeklyVideosDone,
    weeklyVideos: plan ? Number(plan.weekly_videos) : 0,
    weeklyMinutes,
    weeklyTargetMinutes: plan ? Number(plan.daily_minutes) * 5 : 0
  }
}

router.get('/', authRequired, asyncHandler(async (req, res) => {
  const row = await db.one(
    `SELECT p.*, s.name AS subject_name FROM weChat_study_plan p
       LEFT JOIN weChat_subject s ON s.id = p.subject_id
      WHERE p.user_id = ? AND p.status = 1 ORDER BY p.id DESC LIMIT 1`,
    [req.user.id]
  )
  ok(res, { plan: toPlan(row), progress: await progress(req.user.id, row) })
}))

router.post('/', authRequired, asyncHandler(async (req, res) => {
  const targetScore = Number(req.body.targetScore || 90)
  const dailyMinutes = Number(req.body.dailyMinutes || 60)
  const weeklyVideos = Number(req.body.weeklyVideos || 5)
  const grade = req.body.grade ? Number(req.body.grade) : Number(req.user.grade)
  const subjectId = req.body.subjectId ? Number(req.body.subjectId) : null
  if (req.body.targetDate && !require('../utils/date').toDate(req.body.targetDate)) throw badRequest('目标日期格式不正确')
  if (!Number.isFinite(targetScore) || targetScore <= 0 || targetScore > 150) throw badRequest('目标分数不合法')
  if (!Number.isInteger(grade) || grade < 1 || grade > 12) throw badRequest('年级不合法')
  const now = nowText()
  const id = await db.transaction(async conn => {
    await conn.query('UPDATE weChat_study_plan SET status = 2, updated_at = ? WHERE user_id = ? AND status = 1', [now, req.user.id])
    const [result] = await conn.query(
      `INSERT INTO weChat_study_plan
        (user_id, subject_id, grade, target_score, target_date, daily_minutes, weekly_videos, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        req.user.id, subjectId, grade, targetScore,
        req.body.targetDate ? String(req.body.targetDate).slice(0, 10) : null,
        Math.max(1, dailyMinutes), Math.max(1, weeklyVideos), now, now
      ]
    )
    return result.insertId
  })
  const row = await db.one(
    `SELECT p.*, s.name AS subject_name FROM weChat_study_plan p
       LEFT JOIN weChat_subject s ON s.id = p.subject_id WHERE p.id = ?`,
    [id]
  )
  ok(res, { plan: toPlan(row), progress: await progress(req.user.id, row) })
}))

router.put('/:id', authRequired, asyncHandler(async (req, res) => {
  const id = Number(req.params.id)
  const row = await db.one('SELECT * FROM weChat_study_plan WHERE id = ?', [id])
  if (!row) throw notFound('学习计划不存在')
  if (Number(row.user_id) !== Number(req.user.id)) throw forbidden('只能修改自己的计划')
  const fields = []
  const params = []
  if (req.body.subjectId !== undefined) { fields.push('subject_id = ?'); params.push(req.body.subjectId ? Number(req.body.subjectId) : null) }
  if (req.body.targetScore !== undefined) {
    const score = Number(req.body.targetScore)
    if (!Number.isFinite(score) || score <= 0 || score > 150) throw badRequest('目标分数不合法')
    fields.push('target_score = ?'); params.push(score)
  }
  if (req.body.targetDate !== undefined) {
    if (req.body.targetDate && !require('../utils/date').toDate(req.body.targetDate)) throw badRequest('目标日期格式不正确')
    fields.push('target_date = ?'); params.push(req.body.targetDate ? String(req.body.targetDate).slice(0, 10) : null)
  }
  if (req.body.dailyMinutes !== undefined) { fields.push('daily_minutes = ?'); params.push(Math.max(1, Number(req.body.dailyMinutes) || 1)) }
  if (req.body.weeklyVideos !== undefined) { fields.push('weekly_videos = ?'); params.push(Math.max(1, Number(req.body.weeklyVideos) || 1)) }
  if (!fields.length) throw badRequest('没有可修改的字段')
  fields.push('updated_at = ?'); params.push(nowText(), id, req.user.id)
  await db.query(`UPDATE weChat_study_plan SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`, params)
  const fresh = await db.one(
    `SELECT p.*, s.name AS subject_name FROM weChat_study_plan p
       LEFT JOIN weChat_subject s ON s.id = p.subject_id WHERE p.id = ?`,
    [id]
  )
  ok(res, { plan: toPlan(fresh), progress: await progress(req.user.id, fresh) })
}))

module.exports = router
