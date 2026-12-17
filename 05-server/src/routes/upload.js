const express = require('express')
const fs = require('fs')
const fsp = fs.promises
const multer = require('multer')
const config = require('../config')
const db = require('../db')
const storage = require('../services/storage')
const { uploadAuth, signUploadToken } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, forbidden, notFound, ApiError } = require('../utils/http')
const { nowText } = require('../utils/date')
const { uuid, ticketCode } = require('../utils/ids')

const router = express.Router()
const ticketAttempts = new Map()
const TICKET_WINDOW_MS = 10 * 60 * 1000
const TICKET_MAX_ATTEMPTS = 10

function checkTicketRate(ip) {
  const now = Date.now()
  const item = ticketAttempts.get(ip)
  if (!item || item.resetAt <= now) {
    ticketAttempts.set(ip, { count: 1, resetAt: now + TICKET_WINDOW_MS })
    return
  }
  if (item.count >= TICKET_MAX_ATTEMPTS) {
    throw badRequest('上传码尝试次数过多，请 10 分钟后再试')
  }
  item.count += 1
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.upload.maxChunkBytes } })

function ensureTeacher(req) {
  const role = Number(req.user.role)
  if (role === 9) return
  if (role !== 2 || Number(req.user.audit_status) !== 2) {
    throw forbidden('仅已审核老师可以上传')
  }
}

async function getSession(req) {
  const session = await db.one(
    'SELECT * FROM weChat_upload_session WHERE id = ? AND user_id = ?',
    [String(req.body.uploadId || req.query.uploadId || ''), req.user.id]
  )
  if (!session) throw new ApiError(2001, '上传会话不存在或不属于当前用户')
  return session
}

router.post('/init', uploadAuth, asyncHandler(async (req, res) => {
  ensureTeacher(req)
  const fileName = String(req.body.fileName || '').trim()
  const fileType = String(req.body.fileType || 'video')
  const subjectId = Number(req.body.subjectId)
  const courseId = req.body.courseId ? Number(req.body.courseId) : null
  const fileSize = Number(req.body.fileSize)
  const chunkSize = Math.min(
    config.upload.maxChunkBytes,
    Math.max(64 * 1024, Number(req.body.chunkSize) || config.upload.defaultChunkBytes)
  )
  if (!fileName) throw badRequest('fileName 不能为空')
  if (!['video', 'image'].includes(fileType)) throw badRequest('fileType 只能是 video/image')
  if (!Number.isInteger(subjectId) || subjectId <= 0) throw badRequest('subjectId 不能为空')
  if (!Number.isFinite(fileSize) || fileSize <= 0) throw badRequest('fileSize 不合法')
  const sizeLimit = fileType === 'image' ? config.upload.maxImageBytes : config.upload.maxVideoBytes
  if (fileSize > sizeLimit) throw badRequest('文件超过大小限制')
  const expectedChunks = Math.ceil(fileSize / chunkSize)
  if (req.body.totalChunks && Number(req.body.totalChunks) !== expectedChunks) {
    throw badRequest('totalChunks 与 fileSize/chunkSize 不一致')
  }
  const totalChunks = expectedChunks
  if ((totalChunks - 1) * chunkSize >= fileSize || totalChunks * chunkSize < fileSize) {
    throw badRequest('分片参数不一致')
  }

  const subject = await db.one('SELECT * FROM weChat_subject WHERE id = ? AND status = 1', [subjectId])
  if (!subject) throw notFound('学科不存在')
  if (courseId) {
    const course = await db.one('SELECT * FROM weChat_course WHERE id = ?', [courseId])
    if (!course) throw notFound('课程不存在')
    if (Number(course.teacher_id) !== Number(req.user.id)) throw forbidden('只能向自己的课程上传')
  }
  try {
    if (fileType === 'video') storage.safeExt(fileName, storage.VIDEO_EXT)
  } catch (err) {
    throw badRequest(err.message)
  }

  const uploadId = uuid()
  const tempDir = await storage.createTempDir(uploadId)
  const now = nowText()
  await db.query(
    `INSERT INTO weChat_upload_session
      (id, user_id, file_name, file_type, subject_id, course_id, total_chunks, chunk_size,
       received_chunks, file_size, temp_dir, result_url, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, '', 0, ?, ?)`,
    [uploadId, req.user.id, fileName.slice(0, 255), fileType, subjectId, courseId, totalChunks, chunkSize, fileSize, tempDir, now, now]
  )
  ok(res, { uploadId, chunkSize, uploaded: [] })
}))

router.post('/chunk', uploadAuth, upload.single('chunk'), asyncHandler(async (req, res) => {
  ensureTeacher(req)
  const session = await getSession(req)
  if (Number(session.status) !== 0) throw new ApiError(2001, '上传会话已结束')
  const index = Number(req.body.index)
  if (!Number.isInteger(index) || index < 0 || index >= Number(session.total_chunks)) {
    throw new ApiError(2002, '分片序号不合法')
  }
  if (!req.file || !req.file.buffer || !req.file.buffer.length) throw new ApiError(2002, '分片内容为空')
  const expectedSize = index === Number(session.total_chunks) - 1
    ? Number(session.file_size) - index * Number(session.chunk_size)
    : Number(session.chunk_size)
  if (req.file.buffer.length !== expectedSize) throw new ApiError(2002, '分片大小与约定不一致')
  await storage.writeChunk(session.temp_dir, index, req.file.buffer)
  const chunks = await storage.listChunks(session.temp_dir)
  await db.query(
    'UPDATE weChat_upload_session SET received_chunks = ?, updated_at = ? WHERE id = ? AND user_id = ?',
    [chunks.length, nowText(), session.id, req.user.id]
  )
  ok(res, { index, received: chunks.length, total: Number(session.total_chunks) })
}))

router.get('/status', uploadAuth, asyncHandler(async (req, res) => {
  ensureTeacher(req)
  const session = await getSession(req)
  const uploaded = await storage.listChunks(session.temp_dir)
  ok(res, {
    uploadId: session.id,
    status: Number(session.status),
    totalChunks: Number(session.total_chunks),
    receivedChunks: uploaded.length,
    uploaded,
    resultUrl: session.result_url || ''
  })
}))

router.post('/complete', uploadAuth, asyncHandler(async (req, res) => {
  ensureTeacher(req)
  const session = await getSession(req)
  if (Number(session.status) === 1) {
    let videoId = session.video_id ? Number(session.video_id) : null
    if (!videoId) {
      const bound = await db.one('SELECT id FROM weChat_video WHERE video_url = ? LIMIT 1', [session.result_url])
      videoId = bound ? Number(bound.id) : null
      if (videoId) await db.query('UPDATE weChat_upload_session SET video_id = ? WHERE id = ?', [videoId, session.id])
    }
    return ok(res, {
      uploadId: session.id,
      videoId,
      relativeUrl: session.result_url,
      videoUrl: storage.relativeToUrl(session.result_url),
      fileSize: Number(session.file_size)
    })
  }
  if (Number(session.status) !== 0) throw new ApiError(2003, '上传会话不可合并')

  const willCreateVideo = session.file_type === 'video' && !!req.body.title && !!session.course_id
  const priceProvided = req.body.price !== undefined && String(req.body.price).trim() !== ''
  let course = null
  let accessType = 0
  let price = 0
  if (willCreateVideo) {
    accessType = Number(req.body.accessType || 0)
    price = priceProvided ? Number(req.body.price) : 0
    if (![0, 1, 2, 3].includes(accessType)) throw badRequest('accessType 不合法')
    if (accessType >= 2 && priceProvided && (!Number.isFinite(price) || price < 0)) throw badRequest('价格不合法')
    if (accessType <= 1 && priceProvided && price !== 0) throw badRequest('免费/VIP 视频不需要价格')
    course = await db.one('SELECT * FROM weChat_course WHERE id = ?', [session.course_id])
    if (!course) throw notFound('课程不存在')
    if (Number(course.teacher_id) !== Number(req.user.id)) throw forbidden('只能向自己的课程上传')
  }

  // 原子领取合并任务，避免两个 complete 请求重复合并/建视频
  const claim = await db.query(
    'UPDATE weChat_upload_session SET status = 3, updated_at = ? WHERE id = ? AND user_id = ? AND status = 0',
    [nowText(), session.id, req.user.id]
  )
  if (!claim.affectedRows) throw new ApiError(2003, '上传正在处理或已完成')

  try {
    const uploaded = await storage.listChunks(session.temp_dir)
    if (uploaded.length !== Number(session.total_chunks)) throw new ApiError(2003, '分片缺失，无法合并')
    let uploadedBytes = 0
    for (const index of uploaded) {
      const stat = await fsp.stat(await storage.tempChunkPath(session.temp_dir, index))
      uploadedBytes += stat.size
    }
    const sizeLimit = session.file_type === 'image' ? config.upload.maxImageBytes : config.upload.maxVideoBytes
    if (uploadedBytes > sizeLimit) throw new ApiError(2003, '合并文件超过大小限制')
    if (uploadedBytes !== Number(session.file_size)) throw new ApiError(2003, '分片总大小与声明不一致')

    const subject = session.file_type === 'image'
      ? null
      : await db.one('SELECT code FROM weChat_subject WHERE id = ?', [session.subject_id])
    if (session.file_type !== 'image' && !subject) throw notFound('学科不存在')
    const merged = await storage.mergeChunks(
      session.temp_dir, Number(session.total_chunks), subject ? subject.code : '', session.file_name, session.file_type
    )
    if (merged.fileSize !== uploadedBytes) throw new ApiError(2003, '合并后文件大小异常')

    let videoId = null
    if (willCreateVideo) {
      const now = nowText()
      videoId = await db.transaction(async conn => {
        const [rows] = await conn.query('SELECT * FROM weChat_upload_session WHERE id = ? FOR UPDATE', [session.id])
        const locked = rows[0]
        if (!locked || Number(locked.status) !== 3 || locked.video_id) {
          throw new ApiError(2003, '上传会话已被处理')
        }
        const [insert] = await conn.query(
          `INSERT INTO weChat_video
            (course_id, subject_id, teacher_id, grade, access_type, title, description, video_url, cover_url,
             duration, file_size, sort, status, view_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)`,
          [
            course.id, course.subject_id, req.user.id, course.grade, accessType,
            String(req.body.title).slice(0, 100), String(req.body.description || ''), merged.relativeUrl,
            String(req.body.coverUrl || ''), Math.max(0, Number(req.body.duration) || 0), merged.fileSize, now, now
          ]
        )
        if (accessType === 2 || accessType === 3) {
          const refId = accessType === 2 ? course.id : insert.insertId
          const productTitle = accessType === 2 ? `${course.title}（系列）` : `${req.body.title}（单视频）`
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
        await conn.query(
          'UPDATE weChat_upload_session SET status = 1, result_url = ?, file_size = ?, video_id = ?, updated_at = ? WHERE id = ?',
          [merged.relativeUrl, merged.fileSize, insert.insertId, nowText(), session.id]
        )
        return insert.insertId
      })
    } else {
      await db.query(
        'UPDATE weChat_upload_session SET status = 1, result_url = ?, file_size = ?, updated_at = ? WHERE id = ? AND user_id = ?',
        [merged.relativeUrl, merged.fileSize, nowText(), session.id, req.user.id]
      )
    }
    await storage.removeTemp(session.temp_dir)

    ok(res, {
      uploadId: session.id,
      videoId,
      relativeUrl: merged.relativeUrl,
      videoUrl: storage.relativeToUrl(merged.relativeUrl),
      fileSize: merged.fileSize
    })
  } catch (err) {
    await db.query('UPDATE weChat_upload_session SET status = 0, updated_at = ? WHERE id = ? AND status = 3', [nowText(), session.id])
    throw err
  }
}))
router.post('/cancel', uploadAuth, asyncHandler(async (req, res) => {
  ensureTeacher(req)
  const session = await getSession(req)
  await storage.removeTemp(session.temp_dir)
  await db.query('UPDATE weChat_upload_session SET status = 2, updated_at = ? WHERE id = ? AND user_id = ?', [nowText(), session.id, req.user.id])
  ok(res, null)
}))

router.post('/image', uploadAuth, upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file || !req.file.buffer) throw badRequest('请选择图片')
  if (req.file.size > config.upload.maxImageBytes) throw badRequest('图片超过 10MB')
  let saved
  try {
    saved = await storage.saveImage(req.file.buffer, req.file.originalname || 'image.jpg')
  } catch (err) {
    throw badRequest(err.message)
  }
  ok(res, { url: saved.url, relativeUrl: saved.relativeUrl })
}))

router.post('/ticket', uploadAuth, asyncHandler(async (req, res) => {
  ensureTeacher(req)
  const now = new Date()
  const expire = new Date(now.getTime() + config.upload.ticketTtlMinutes * 60 * 1000)
  let code = ''
  for (let i = 0; i < 20; i += 1) {
    const candidate = ticketCode()
    const exists = await db.one('SELECT id FROM weChat_upload_ticket WHERE code = ?', [candidate])
    if (!exists) { code = candidate; break }
  }
  if (!code) throw new Error('生成上传码失败')
  await db.query(
    `INSERT INTO weChat_upload_ticket (code, teacher_id, expires_at, used_at, status, created_at)
     VALUES (?, ?, ?, NULL, 0, ?)`,
    [code, req.user.id, nowText(expire), nowText()]
  )
  ok(res, { code, expiresAt: nowText(expire), webUrl: config.webUploadUrl })
}))

router.post('/ticket/redeem', asyncHandler(async (req, res) => {
  checkTicketRate(req.ip || 'unknown')
  const code = String(req.body.code || '').trim()
  if (!/^\d{6}$/.test(code)) throw badRequest('请输入 6 位数字上传码')
  const result = await db.transaction(async conn => {
    const [rows] = await conn.query(
      'SELECT * FROM weChat_upload_ticket WHERE code = ? LIMIT 1 FOR UPDATE',
      [code]
    )
    const ticket = rows[0]
    if (!ticket) return { error: { code: 2001, msg: '上传码不存在' } }
    if (Number(ticket.status) === 1) return { error: { code: 2001, msg: '上传码已使用' } }
    const expires = new Date(String(ticket.expires_at).replace(/-/g, '/'))
    if (Number(ticket.status) === 2 || expires.getTime() <= Date.now()) {
      await conn.query('UPDATE weChat_upload_ticket SET status = 2 WHERE id = ?', [ticket.id])
      return { error: { code: 2001, msg: '上传码已过期' } }
    }
    const [users] = await conn.query('SELECT * FROM weChat_user WHERE id = ? LIMIT 1', [ticket.teacher_id])
    const teacher = users[0]
    if (!teacher || Number(teacher.status) !== 1 || Number(teacher.role) !== 2 || Number(teacher.audit_status) !== 2) {
      return { error: { code: 1003, msg: '老师账号不可用' } }
    }
    await conn.query('UPDATE weChat_upload_ticket SET status = 1, used_at = ? WHERE id = ?', [nowText(), ticket.id])
    return { teacher, ticketId: ticket.id }
  })
  if (result.error) throw new ApiError(result.error.code, result.error.msg)
  ticketAttempts.delete(req.ip || 'unknown')

  const subjects = await db.query('SELECT * FROM weChat_subject WHERE status = 1 ORDER BY sort ASC, id ASC')
  const courses = await db.query(
    `SELECT c.id, c.title, c.grade, c.subject_id, s.name AS subject_name
       FROM weChat_course c JOIN weChat_subject s ON s.id = c.subject_id
      WHERE c.teacher_id = ? AND c.status = 1 ORDER BY c.grade ASC, c.id ASC`,
    [result.teacher.id]
  )
  ok(res, {
    uploadToken: signUploadToken(result.teacher, result.ticketId),
    teacher: { id: Number(result.teacher.id), nickname: result.teacher.nickname || '' },
    subjects: subjects.map(s => ({ id: Number(s.id), code: s.code, name: s.name })),
    courses: courses.map(c => ({
      id: Number(c.id), title: c.title, grade: Number(c.grade),
      subjectId: Number(c.subject_id), subjectName: c.subject_name
    }))
  })
}))

module.exports = router
