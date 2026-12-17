const express = require('express')
const db = require('../db')
const access = require('../services/access')
const payments = require('../services/payments')
const { authRequired, optionalAuth, requireTeacherActive } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, forbidden, notFound, ApiError } = require('../utils/http')
const { nowText } = require('../utils/date')
const { toVideo } = require('../utils/serialize')

const router = express.Router()

const VIDEO_SELECT = `SELECT v.*, c.title AS course_title, c.status AS course_status, s.name AS subject_name, s.code AS subject_code,
                              u.nickname AS teacher_name, g.name AS grade_name
                         FROM weChat_video v
                         JOIN weChat_course c ON c.id = v.course_id
                         JOIN weChat_subject s ON s.id = v.subject_id
                         JOIN weChat_user u ON u.id = v.teacher_id
                         LEFT JOIN weChat_grade g ON g.grade = v.grade`

router.get('/', optionalAuth, asyncHandler(async (req, res) => {
  const where = ['v.status = 1', 'c.status = 1']
  const params = []
  for (const [key, column] of [['grade', 'v.grade'], ['subjectId', 'v.subject_id'], ['courseId', 'v.course_id'], ['teacherId', 'v.teacher_id']]) {
    if (req.query[key]) { where.push(`${column} = ?`); params.push(Number(req.query[key])) }
  }
  if (req.query.keyword) {
    where.push('(v.title LIKE ? OR v.description LIKE ?)')
    const kw = `%${String(req.query.keyword).slice(0, 50)}%`
    params.push(kw, kw)
  }
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30))
  const rows = await db.query(
    `${VIDEO_SELECT} WHERE ${where.join(' AND ')} ORDER BY v.created_at DESC, v.id DESC LIMIT ?`,
    [...params, limit]
  )
  let list
  if (req.user) {
    list = await access.decorateVideos(req.user, rows)
    list.forEach(v => { delete v.videoUrl })
  } else {
    list = rows.map(row => {
      const video = toVideo(row)
      delete video.videoUrl
      video.locked = Number(video.accessType) > 0
      return video
    })
  }
  ok(res, list)
}))

router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
  const row = await db.one(`${VIDEO_SELECT} WHERE v.id = ?`, [Number(req.params.id)])
  if (!row) throw notFound('视频不存在')
  if (Number(row.status) !== 1 && !access.isOwner(req.user || {}, row)) throw notFound('视频不存在或未上架')
  if (Number(row.course_status) !== 1 && !access.isOwner(req.user || {}, row)) throw notFound('课程已下架')
  if (Number(row.status) === 1) {
    await db.query('UPDATE weChat_video SET view_count = view_count + 1 WHERE id = ?', [row.id])
    row.view_count = Number(row.view_count || 0) + 1
  }
  const video = toVideo(row)
  if (req.user) {
    const info = await access.getVideoAccess(req.user, row)
    video.access = info
    video.locked = info.locked
    video.accessText = info.accessText
    video.accessClass = info.accessClass
    if (!info.allowed || Number(row.status) !== 1) video.videoUrl = ''
  } else {
    video.locked = Number(row.access_type) > 0
    video.videoUrl = ''
    video.access = {
      locked: video.locked,
      allowed: !video.locked,
      timeRequired: Number(row.access_type) === 1,
      reason: video.locked ? '请先登录/购买' : '免费视频'
    }
  }
  ok(res, video)
}))

router.get('/:id/access', authRequired, asyncHandler(async (req, res) => {
  const row = await db.one(
    `SELECT v.*, c.status AS course_status FROM weChat_video v
       JOIN weChat_course c ON c.id = v.course_id WHERE v.id = ?`,
    [Number(req.params.id)]
  )
  if (!row) throw notFound('视频不存在')
  if (Number(row.status) !== 1 && !access.isOwner(req.user, row)) throw notFound('视频不存在或未上架')
  if (Number(row.course_status) !== 1 && !access.isOwner(req.user, row)) throw notFound('课程已下架')
  const info = await access.getVideoAccess(req.user, row)
  ok(res, info)
}))

router.post('/:id/unlock', authRequired, asyncHandler(async (req, res) => {
  if (!require('../config').mockPay) throw badRequest('当前环境未开启模拟支付')
  const row = await db.one(
    `SELECT v.*, c.status AS course_status FROM weChat_video v
       JOIN weChat_course c ON c.id = v.course_id WHERE v.id = ? AND v.status = 1`,
    [Number(req.params.id)]
  )
  if (!row) throw notFound('视频不存在或未上架')
  if (Number(row.course_status) !== 1 && !access.isOwner(req.user, row)) throw notFound('课程已下架')
  if (access.isOwner(req.user, row)) throw badRequest('老师无需购买自己的视频')
  const info = await access.getVideoAccess(req.user, row)
  if (info.allowed) {
    return ok(res, { alreadyUnlocked: true, access: info })
  }
  let product
  if (Number(row.access_type) === 1) {
    product = await db.one('SELECT * FROM weChat_product WHERE type = 1 AND status = 1 ORDER BY sort ASC, id ASC LIMIT 1')
  } else {
    product = info.product ? await db.one('SELECT * FROM weChat_product WHERE id = ? AND status = 1', [info.product.id]) : null
  }
  if (!product) throw badRequest('商品未配置，暂时无法购买')

  const result = await db.transaction(async conn => {
    const order = await payments.createOrder(conn, req.user, product, Number(product.price))
    const paid = await payments.payOrder(conn, req.user, {
      id: order.id,
      user_id: req.user.id,
      product_type: product.type,
      ref_id: product.ref_id,
      product_id: product.id
    })
    return { orderNo: order.orderNo, ...paid }
  })
  const fresh = await access.getVideoAccess(req.user, row)
  ok(res, { orderNo: result.orderNo, expireAt: result.expireAt, access: fresh })
}))

router.post('/', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const uploadId = String(req.body.uploadId || '').trim()
  const courseId = Number(req.body.courseId)
  const title = String(req.body.title || '').trim()
  const accessType = Number(req.body.accessType || 0)
  if (!uploadId) throw badRequest('uploadId 不能为空')
  if (!Number.isInteger(courseId) || courseId <= 0) throw badRequest('courseId 不能为空')
  if (!title) throw badRequest('视频标题不能为空')
  if (![0, 1, 2, 3].includes(accessType)) throw badRequest('accessType 不合法')

  const session = await db.one('SELECT * FROM weChat_upload_session WHERE id = ? AND user_id = ?', [uploadId, req.user.id])
  if (!session) throw new ApiError(2001, '上传会话不存在或不属于当前用户')
  if (Number(session.status) !== 1 || !session.result_url) throw new ApiError(2003, '上传尚未完成')

  const course = await db.one('SELECT * FROM weChat_course WHERE id = ?', [courseId])
  if (!course) throw notFound('课程不存在')
  if (Number(course.teacher_id) !== Number(req.user.id)) throw forbidden('只能向自己的课程上传视频')
  const grade = Number(course.grade)
  if (Number(req.user.role) !== 9) {
    const grades = (await db.query('SELECT grade FROM weChat_teacher_grade WHERE teacher_id = ?', [req.user.id])).map(r => Number(r.grade))
    if (!grades.includes(grade)) throw forbidden('课程年级不在你的任教范围内')
  }

  const priceProvided = req.body.price !== undefined && String(req.body.price).trim() !== ''
  const price = priceProvided ? Number(req.body.price) : 0
  if (accessType >= 2 && priceProvided && (!Number.isFinite(price) || price < 0)) throw badRequest('价格不合法')
  if (accessType <= 1 && priceProvided && price !== 0) throw badRequest('免费/VIP 视频不需要价格')

  const now = nowText()
  const result = await db.transaction(async conn => {
    const [sessions] = await conn.query(
      'SELECT * FROM weChat_upload_session WHERE id = ? AND user_id = ? FOR UPDATE',
      [uploadId, req.user.id]
    )
    const locked = sessions[0]
    if (!locked) throw new ApiError(2001, '上传会话不存在或不属于当前用户')
    if (Number(locked.status) !== 1 || !locked.result_url) throw new ApiError(2003, '上传尚未完成')
    if (locked.video_id) throw badRequest('该上传文件已绑定视频')
    const [bound] = await conn.query('SELECT id FROM weChat_video WHERE video_url = ? LIMIT 1', [locked.result_url])
    if (bound[0]) throw badRequest('该上传文件已绑定视频')

    const [insert] = await conn.query(
      `INSERT INTO weChat_video
        (course_id, subject_id, teacher_id, grade, access_type, title, description, video_url, cover_url,
         duration, file_size, sort, status, view_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        course.id, course.subject_id, req.user.id, grade, accessType, title.slice(0, 100),
        String(req.body.description || ''), locked.result_url, String(req.body.coverUrl || ''),
        Math.max(0, Number(req.body.duration) || 0), Number(locked.file_size || 0),
        Number(req.body.sort) || 0, Number(req.body.status) === 0 ? 0 : 1, now, now
      ]
    )
    if (accessType === 2 || accessType === 3) {
      const refId = accessType === 2 ? course.id : insert.insertId
      const productTitle = accessType === 2 ? `${course.title}（系列）` : `${title}（单视频）`
      const [products] = await conn.query(
        'SELECT id FROM weChat_product WHERE type = ? AND ref_id = ? ORDER BY id ASC LIMIT 1',
        [accessType, refId]
      )
      if (products[0]) {
        if (priceProvided) {
          await conn.query('UPDATE weChat_product SET title = ?, price = ?, status = 1, updated_at = ? WHERE id = ?', [productTitle, price, now, products[0].id])
        } else {
          await conn.query('UPDATE weChat_product SET title = ?, status = 1, updated_at = ? WHERE id = ?', [productTitle, now, products[0].id])
        }
      } else {
        await conn.query(
          `INSERT INTO weChat_product (type, ref_id, title, price, original_price, duration_days, status, sort, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, 0, 1, 99, ?, ?)`,
          [accessType, refId, productTitle, price, now, now]
        )
      }
    }
    await conn.query('UPDATE weChat_upload_session SET video_id = ?, updated_at = ? WHERE id = ?', [insert.insertId, nowText(), locked.id])
    return insert.insertId
  })

  const row = await db.one(`${VIDEO_SELECT} WHERE v.id = ?`, [result])
  ok(res, toVideo(row))
}))

router.put('/:id', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const row = await db.one('SELECT * FROM weChat_video WHERE id = ?', [Number(req.params.id)])
  if (!row) throw notFound('视频不存在')
  if (Number(row.teacher_id) !== Number(req.user.id)) throw forbidden('只能操作自己的视频')
  const fields = []
  const params = []
  for (const [key, column, max] of [['title', 'title', 100], ['description', 'description', 5000], ['coverUrl', 'cover_url', 500]]) {
    if (req.body[key] !== undefined) { fields.push(`${column} = ?`); params.push(String(req.body[key] || '').slice(0, max)) }
  }
  if (req.body.sort !== undefined) { fields.push('sort = ?'); params.push(Number(req.body.sort) || 0) }
  if (req.body.status !== undefined) {
    if (![0, 1, 2].includes(Number(req.body.status))) throw badRequest('status 只能是 0/1/2')
    fields.push('status = ?'); params.push(Number(req.body.status))
  }
  if (!fields.length) throw badRequest('没有可修改的字段')
  fields.push('updated_at = ?'); params.push(nowText(), row.id, req.user.id)
  await db.query(`UPDATE weChat_video SET ${fields.join(', ')} WHERE id = ? AND teacher_id = ?`, params)
  const fresh = await db.one(`${VIDEO_SELECT} WHERE v.id = ?`, [row.id])
  ok(res, toVideo(fresh))
}))

router.delete('/:id', authRequired, requireTeacherActive, asyncHandler(async (req, res) => {
  const row = await db.one('SELECT * FROM weChat_video WHERE id = ?', [Number(req.params.id)])
  if (!row) throw notFound('视频不存在')
  if (Number(row.teacher_id) !== Number(req.user.id)) throw forbidden('只能操作自己的视频')
  await db.query('UPDATE weChat_video SET status = 3, updated_at = ? WHERE id = ? AND teacher_id = ?', [nowText(), row.id, req.user.id])
  ok(res, null)
}))

module.exports = router
