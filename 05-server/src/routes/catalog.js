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

// 前端公共开关（仅返回支付/购买入口开关，供小程序控制 VIP 相关入口显示）
router.get('/features', asyncHandler(async (req, res) => {
  const row = await db.one('SELECT feature_key, enabled FROM weChat_feature_flag WHERE feature_key = ?', ['payment_enabled'])
  ok(res, [{
    key: 'payment_enabled',
    name: 'VIP/购买入口',
    enabled: !!(row && Number(row.enabled) === 1),
    desc: '关闭后隐藏 VIP、系列、单视频购买入口'
  }])
}))

module.exports = router
