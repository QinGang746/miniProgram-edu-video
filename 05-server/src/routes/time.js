const express = require('express')
const config = require('../config')
const db = require('../db')
const access = require('../services/access')
const { authRequired } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, forbidden, notFound, pageParams, pageResult } = require('../utils/http')
const { nowText, todayText } = require('../utils/date')
const { uuid } = require('../utils/ids')

const router = express.Router()

async function ensureAccount(userId) {
  let account = await db.one('SELECT * FROM weChat_time_account WHERE user_id = ?', [userId])
  if (!account) {
    await db.query(
      'INSERT INTO weChat_time_account (user_id, balance_seconds, total_earned, total_consumed, updated_at) VALUES (?, 0, 0, 0, ?) ON DUPLICATE KEY UPDATE user_id = user_id',
      [userId, nowText()]
    )
    account = await db.one('SELECT * FROM weChat_time_account WHERE user_id = ?', [userId])
  }
  return account
}

router.get('/account', authRequired, asyncHandler(async (req, res) => {
  const account = await ensureAccount(req.user.id)
  ok(res, {
    balanceSeconds: Number(account.balance_seconds || 0),
    totalEarned: Number(account.total_earned || 0),
    totalConsumed: Number(account.total_consumed || 0),
    isVip: access.isVip(req.user),
    vipExpireAt: req.user.vip_expire_at || null
  })
}))

router.get('/tasks', authRequired, asyncHandler(async (req, res) => {
  await ensureAccount(req.user.id)
  const today = todayText()
  const tasks = await db.query('SELECT * FROM weChat_time_task WHERE status = 1 ORDER BY sort ASC, id ASC')
  const records = await db.query(
    'SELECT task_id, COUNT(*) AS done FROM weChat_time_task_record WHERE user_id = ? AND task_date = ? GROUP BY task_id',
    [req.user.id, today]
  )
  const map = {}
  records.forEach(r => { map[Number(r.task_id)] = Number(r.done) })
  ok(res, tasks.map(t => {
    const done = map[Number(t.id)] || 0
    return {
      id: Number(t.id),
      type: t.type,
      title: t.title,
      description: t.description || '',
      rewardSeconds: Number(t.reward_seconds),
      dailyLimit: Number(t.daily_limit),
      doneToday: done,
      left: Math.max(0, Number(t.daily_limit) - done)
    }
  }))
}))

router.post('/tasks/:id/claim', authRequired, asyncHandler(async (req, res) => {
  const taskId = Number(req.params.id)
  const today = todayText()
  const result = await db.transaction(async conn => {
    const [tasks] = await conn.query('SELECT * FROM weChat_time_task WHERE id = ? AND status = 1 FOR UPDATE', [taskId])
    const task = tasks[0]
    if (!task) throw notFound('任务不存在')
    const [records] = await conn.query(
      'SELECT COUNT(*) AS done FROM weChat_time_task_record WHERE user_id = ? AND task_id = ? AND task_date = ?',
      [req.user.id, taskId, today]
    )
    const done = Number(records[0].done || 0)
    if (done >= Number(task.daily_limit)) throw badRequest('今日已完成')
    const [accounts] = await conn.query('SELECT * FROM weChat_time_account WHERE user_id = ? FOR UPDATE', [req.user.id])
    let account = accounts[0]
    if (!account) {
      await conn.query(
        'INSERT INTO weChat_time_account (user_id, balance_seconds, total_earned, total_consumed, updated_at) VALUES (?, 0, 0, 0, ?) ON DUPLICATE KEY UPDATE user_id = user_id',
        [req.user.id, nowText()]
      )
      account = { balance_seconds: 0, total_earned: 0, total_consumed: 0 }
    }
    const reward = Number(task.reward_seconds)
    const balance = Number(account.balance_seconds || 0) + reward
    await conn.query(
      'UPDATE weChat_time_account SET balance_seconds = ?, total_earned = total_earned + ?, updated_at = ? WHERE user_id = ?',
      [balance, reward, nowText(), req.user.id]
    )
    await conn.query(
      `INSERT INTO weChat_time_task_record (user_id, task_id, task_date, reward_seconds, status, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [req.user.id, taskId, today, reward, nowText()]
    )
    await conn.query(
      `INSERT INTO weChat_time_ledger (user_id, direction, seconds, source, ref_id, balance_after, created_at)
       VALUES (?, 1, ?, ?, ?, ?, ?)`,
      [req.user.id, reward, task.type, taskId, balance, nowText()]
    )
    return { rewardSeconds: reward, balance, doneToday: done + 1, dailyLimit: Number(task.daily_limit) }
  })
  const fresh = await db.one('SELECT * FROM weChat_user WHERE id = ?', [req.user.id])
  if (fresh) req.user = fresh
  ok(res, result)
}))

router.post('/session/start', authRequired, asyncHandler(async (req, res) => {
  const videoId = Number(req.body.videoId)
  if (!Number.isInteger(videoId)) throw badRequest('videoId 不能为空')
  const video = await db.one(
    `SELECT v.*, c.status AS course_status FROM weChat_video v
       JOIN weChat_course c ON c.id = v.course_id WHERE v.id = ? AND v.status = 1`,
    [videoId]
  )
  if (!video) throw notFound('视频不存在或未上架')
  if (Number(video.course_status) !== 1 && !access.isOwner(req.user, video)) throw notFound('课程已下架')
  const info = await access.getVideoAccess(req.user, video)
  if (!info.allowed) throw forbidden(info.reason || '暂无观看权限')
  await ensureAccount(req.user.id)
  const now = nowText()
  await db.query('UPDATE weChat_watch_session SET status = 1 WHERE user_id = ? AND status = 0', [req.user.id])
  const sessionId = uuid()
  await db.query(
    `INSERT INTO weChat_watch_session
      (id, user_id, video_id, started_at, last_heartbeat_at, watched_seconds, status, created_at)
     VALUES (?, ?, ?, ?, NULL, 0, 0, ?)`,
    [sessionId, req.user.id, videoId, now, now]
  )
  const account = await ensureAccount(req.user.id)
  const balance = Number(account.balance_seconds || 0)
  const exempt = Number(video.access_type) === 1 && access.isVip(req.user)
  ok(res, {
    sessionId,
    balance,
    exempt,
    timeRequired: !!info.timeRequired,
    enoughForFullVideo: !info.timeRequired || balance >= Number(video.duration || 0),
    videoDuration: Number(video.duration || 0)
  })
}))

router.post('/session/heartbeat', authRequired, asyncHandler(async (req, res) => {
  const sessionId = String(req.body.sessionId || '')
  const delta = Math.max(1, Math.min(config.time.heartbeatMaxDelta, Number(req.body.deltaSeconds) || 1))
  const session = await db.one(
    'SELECT * FROM weChat_watch_session WHERE id = ? AND user_id = ?',
    [sessionId, req.user.id]
  )
  if (!session) throw notFound('观看会话不存在')
  if (Number(session.status) === 2) {
    return ok(res, { exhausted: true, balance: (await ensureAccount(req.user.id)).balance_seconds, watchedSeconds: Number(session.watched_seconds || 0) })
  }
  if (Number(session.status) !== 0) throw badRequest('观看会话已结束')
  const video = await db.one('SELECT * FROM weChat_video WHERE id = ?', [session.video_id])
  if (!video) throw notFound('视频不存在')
  await ensureAccount(req.user.id)

  const exempt = Number(video.access_type) !== 1 || access.isVip(req.user) || access.isOwner(req.user, video)
  let result
  if (!exempt) {
    result = await db.transaction(async conn => {
      const [accounts] = await conn.query('SELECT * FROM weChat_time_account WHERE user_id = ? FOR UPDATE', [req.user.id])
      const account = accounts[0] || { balance_seconds: 0, total_consumed: 0 }
      const balance = Number(account.balance_seconds || 0)
      const consumed = Math.min(delta, balance)
      const nextBalance = balance - consumed
      if (consumed > 0) {
        await conn.query(
          'UPDATE weChat_time_account SET balance_seconds = ?, total_consumed = total_consumed + ?, updated_at = ? WHERE user_id = ?',
          [nextBalance, consumed, nowText(), req.user.id]
        )
        await conn.query(
          `INSERT INTO weChat_time_ledger (user_id, direction, seconds, source, ref_id, balance_after, created_at)
           VALUES (?, 2, ?, 'watch', ?, ?, ?)`,
          [req.user.id, consumed, video.id, nextBalance, nowText()]
        )
      }
      const watched = Number(session.watched_seconds || 0) + delta
      const status = nextBalance <= 0 ? 2 : 0
      await conn.query(
        'UPDATE weChat_watch_session SET watched_seconds = ?, last_heartbeat_at = ?, status = ? WHERE id = ?',
        [watched, nowText(), status, session.id]
      )
      return { exhausted: nextBalance <= 0, balance: nextBalance, watchedSeconds: watched, consumed }
    })
  } else {
    const watched = Number(session.watched_seconds || 0) + delta
    await db.query(
      'UPDATE weChat_watch_session SET watched_seconds = ?, last_heartbeat_at = ? WHERE id = ?',
      [watched, nowText(), session.id]
    )
    const account = await ensureAccount(req.user.id)
    result = { exhausted: false, balance: Number(account.balance_seconds || 0), watchedSeconds: watched, consumed: 0 }
  }
  ok(res, { ...result, exempt })
}))

router.post('/session/end', authRequired, asyncHandler(async (req, res) => {
  const sessionId = String(req.body.sessionId || '')
  const session = await db.one(
    'SELECT * FROM weChat_watch_session WHERE id = ? AND user_id = ?',
    [sessionId, req.user.id]
  )
  if (!session) throw notFound('观看会话不存在')
  if (Number(session.status) === 0) {
    await db.query('UPDATE weChat_watch_session SET status = 1, last_heartbeat_at = ? WHERE id = ?', [nowText(), session.id])
  }
  const account = await ensureAccount(req.user.id)
  ok(res, {
    status: Number(session.status) === 2 ? 2 : 1,
    watchedSeconds: Number(session.watched_seconds || 0),
    balance: Number(account.balance_seconds || 0)
  })
}))

router.get('/ledger', authRequired, asyncHandler(async (req, res) => {
  const { page, pageSize, offset } = pageParams(req)
  const total = await db.one('SELECT COUNT(*) AS total FROM weChat_time_ledger WHERE user_id = ?', [req.user.id])
  const rows = await db.query(
    `SELECT id, direction, seconds, source, ref_id, balance_after, created_at
       FROM weChat_time_ledger WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [req.user.id, pageSize, offset]
  )
  ok(res, pageResult(rows.map(r => ({
    id: Number(r.id),
    direction: Number(r.direction),
    seconds: Number(r.seconds),
    source: r.source || '',
    refId: r.ref_id == null ? null : Number(r.ref_id),
    balanceAfter: Number(r.balance_after || 0),
    createdAt: r.created_at
  })), page, pageSize, Number(total.total)))
}))

module.exports = router
