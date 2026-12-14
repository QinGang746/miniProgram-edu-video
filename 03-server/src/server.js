const config = require('./config')
const { app, prepare } = require('./app')
const db = require('./db')

async function main() {
  if (config.env === 'production' && config.jwt.secret.includes('dev-only')) {
    throw new Error('生产环境必须设置独立的 JWT_SECRET')
  }
  await prepare()
  await db.health()
  const server = app.listen(config.port, () => {
    console.log(`[weChat-edu-video] API listening on ${config.port}`)
    console.log(`[weChat-edu-video] media root: ${config.mediaRoot}`)
  })
  const shutdown = signal => {
    console.log(`[weChat-edu-video] ${signal}, shutting down...`)
    server.close(async () => {
      try { await db.pool.end() } catch (err) { /* ignore */ }
      process.exit(0)
    })
    setTimeout(() => process.exit(1), 10000).unref()
  }
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

main().catch(err => {
  console.error('[startup failed]', err && err.stack ? err.stack : err)
  process.exit(1)
})
