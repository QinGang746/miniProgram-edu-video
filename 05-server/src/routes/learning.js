const express = require('express')
const db = require('../db')
const { authRequired } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, notFound, pageParams, pageResult } = require('../utils/http')
const { nowText } = require('../utils/date')

const router = express.Router()

router.post('/record', authRequired, asyncHandler(async (req, res) => {
  const videoId = Number(req.body.videoId)
  const progress = Math.max(0, Number(req.body.progress) || 0)
  const duration = Math.max(0, Number(req.body.duration) || 0)
  if (!Number.isInteger(videoId) || videoId <= 0) throw badRequest('videoId 不合法')
  const video = await db.one('SELECT id, duration FROM weChat_video WHERE id = ? AND status = 1', [videoId])
  if (!video) throw notFound('视频不存在或未上架')
  const totalDuration = duration || Number(video.duration || 0)
  const watched = Math.min(progress, totalDuration || progress)
  const finished = totalDuration > 0 && watched / totalDuration >= 0.95 ? 1 : 0
  const now = nowText()
  await db.query(
    `INSERT INTO weChat_learning_record
      (user_id, video_id, progress, duration, finished, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       progress = GREATEST(progress, VALUES(progress)),
       duration = GREATEST(duration, VALUES(duration)),
       finished = GREATEST(finished, VALUES(finished)),
       updated_at = VALUES(updated_at)`,
    [req.user.id, videoId, watched, totalDuration, finished, now, now]
  )
  const row = await db.one('SELECT * FROM weChat_learning_record WHERE user_id = ? AND video_id = ?', [req.user.id, videoId])
  ok(res, {
    videoId,
    progress: Number(row.progress),
    duration: Number(row.duration),
    finished: Number(row.finished) === 1
  })
}))

const HISTORY_SELECT = `SELECT r.id, r.progress, r.duration, r.finished, r.updated_at,
                                v.id AS video_id, v.title, v.cover_url, v.access_type, v.grade,
                                c.title AS course_title, u.nickname AS teacher_name
                           FROM weChat_learning_record r
                           JOIN weChat_video v ON v.id = r.video_id
                           LEFT JOIN weChat_course c ON c.id = v.course_id
                           LEFT JOIN weChat_user u ON u.id = v.teacher_id`

function mapHistory(row) {
  return {
    id: Number(row.id),
    videoId: Number(row.video_id),
    title: row.title,
    coverUrl: row.cover_url || '',
    courseTitle: row.course_title || '',
    teacherName: row.teacher_name || '',
    accessType: Number(row.access_type || 0),
    progress: Number(row.progress || 0),
    duration: Number(row.duration || 0),
    percent: row.duration ? Math.min(100, Math.round(Number(row.progress) / Number(row.duration) * 100)) : 0,
    finished: Number(row.finished) === 1,
    updatedAt: row.updated_at
  }
}

router.get('/continue', authRequired, asyncHandler(async (req, res) => {
  const row = await db.one(
    `${HISTORY_SELECT}
      WHERE r.user_id = ? AND r.finished = 0 AND v.status = 1
      ORDER BY r.updated_at DESC LIMIT 1`,
    [req.user.id]
  )
  ok(res, row ? mapHistory(row) : null)
}))

router.get('/history', authRequired, asyncHandler(async (req, res) => {
  const { page, pageSize, offset } = pageParams(req)
  const total = await db.one('SELECT COUNT(*) AS total FROM weChat_learning_record WHERE user_id = ?', [req.user.id])
  const rows = await db.query(
    `${HISTORY_SELECT} WHERE r.user_id = ? ORDER BY r.updated_at DESC LIMIT ? OFFSET ?`,
    [req.user.id, pageSize, offset]
  )
  ok(res, pageResult(rows.map(mapHistory), page, pageSize, Number(total.total)))
}))

module.exports = router
