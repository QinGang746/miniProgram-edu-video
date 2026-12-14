const express = require('express')
const db = require('../db')
const { asyncHandler, ok } = require('../utils/http')
const { toSubject } = require('../utils/serialize')

const router = express.Router()

router.get('/subjects', asyncHandler(async (req, res) => {
  const rows = await db.query('SELECT * FROM weChat_subject WHERE status = 1 ORDER BY sort ASC, id ASC')
  ok(res, rows.map(toSubject))
}))

router.get('/grades', asyncHandler(async (req, res) => {
  const rows = await db.query('SELECT grade, name, stage FROM weChat_grade ORDER BY sort ASC, grade ASC')
  ok(res, rows.map(r => ({ grade: Number(r.grade), name: r.name, stage: r.stage })))
}))

router.get('/grades/:grade/subjects', asyncHandler(async (req, res) => {
  const rows = await db.query(
    `SELECT s.*, gs.sort AS gs_sort
       FROM weChat_grade_subject gs
       JOIN weChat_subject s ON s.id = gs.subject_id
      WHERE gs.grade = ? AND gs.status = 1 AND s.status = 1
      ORDER BY gs.sort ASC, s.sort ASC`,
    [Number(req.params.grade)]
  )
  ok(res, rows.map(toSubject))
}))

router.get('/banners', asyncHandler(async (req, res) => {
  const rows = await db.query(
    'SELECT id, title, image_url, link_type, link_id, sort FROM weChat_banner WHERE status = 1 ORDER BY sort ASC, id ASC'
  )
  ok(res, rows.map(r => ({
    id: Number(r.id),
    title: r.title,
    imageUrl: r.image_url || '',
    linkType: r.link_type,
    linkId: r.link_id == null ? null : Number(r.link_id)
  })))
}))

module.exports = router
