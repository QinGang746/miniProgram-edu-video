const fs = require('fs')
const path = require('path')
const express = require('express')
const cors = require('cors')
const config = require('./config')
const db = require('./db')
const storage = require('./services/storage')
const { notFoundHandler, errorHandler } = require('./middleware/error')

const authRoutes = require('./routes/auth')
const userRoutes = require('./routes/user')
const catalogRoutes = require('./routes/catalog')
const courseRoutes = require('./routes/courses')
const videoRoutes = require('./routes/videos')
const learningRoutes = require('./routes/learning')
const classRoutes = require('./routes/classes')
const homeworkRoutes = require('./routes/homework')
const uploadRoutes = require('./routes/upload')
const paymentRoutes = require('./routes/payments')
const timeRoutes = require('./routes/time')
const aiRoutes = require('./routes/ai')
const teacherRoutes = require('./routes/teacher')
const adminRoutes = require('./routes/admin')
const studyPlanRoutes = require('./routes/studyPlan')

const app = express()
app.disable('x-powered-by')
if (config.trustProxy && config.trustProxy !== '0') {
  app.set('trust proxy', config.trustProxy === 'true' ? true : Number(config.trustProxy) || 1)
}
app.use(cors({ origin: true }))
app.use(express.json({ limit: '2mb' }))
app.use(express.urlencoded({ extended: true, limit: '2mb' }))

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  next()
})

app.get('/api/health', async (req, res, next) => {
  try {
    const okDb = await db.health()
    res.json({ code: 0, msg: 'ok', data: { status: okDb ? 'ok' : 'degraded', db: okDb } })
  } catch (err) {
    res.status(500).json({ code: 5000, msg: '数据库不可用', data: null })
  }
})

app.use('/static/edu', express.static(config.mediaRoot, {
  fallthrough: true,
  maxAge: '7d',
  setHeaders(res) {
    res.setHeader('Cache-Control', 'public, max-age=604800')
  }
}))
// 本地新结构在 02-web/upload；服务器上仍沿用 04-web-upload 目录，兼容两处
const uploadPageDir = [
  path.join(__dirname, '..', '..', '02-web', 'upload'),
  path.join(__dirname, '..', '..', '04-web-upload')
].find(dir => fs.existsSync(dir)) || path.join(__dirname, '..', '..', '02-web', 'upload')
app.use('/upload', express.static(uploadPageDir))

app.use('/api/auth', authRoutes)
app.use('/api/user', userRoutes)
app.use('/api', catalogRoutes)
app.use('/api/courses', courseRoutes)
app.use('/api/videos', videoRoutes)
app.use('/api/learning', learningRoutes)
app.use('/api/classes', classRoutes)
app.use('/api/homework', homeworkRoutes)
app.use('/api/upload', uploadRoutes)
app.use('/api', paymentRoutes)
app.use('/api/time', timeRoutes)
app.use('/api/ai', aiRoutes)
app.use('/api/teacher', teacherRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/study-plan', studyPlanRoutes)

app.use(notFoundHandler)
app.use(errorHandler)

async function prepare() {
  await storage.ensureBaseDirs()
}

module.exports = { app, prepare }
