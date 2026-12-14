// 阅读时长/观看时长辅助（静态 UI 原型）
// 规则：VIP 会员观看 VIP 视频免阅读时长；非 VIP 可用阅读时长观看，实际播放时扣减；系列/单视频必须购买，时长不能替代。
function getMock() {
  return getApp().globalData.mock
}

function getUser() {
  return getApp().globalData.userInfo
}

function parseDate(value) {
  if (!value) return null
  const date = new Date(String(value).replace(/-/g, '/'))
  return isNaN(date.getTime()) ? null : date
}

function isVip(user) {
  const u = user || getUser()
  const expire = parseDate(u.vipExpireAt)
  return !!expire && expire.getTime() > Date.now()
}

function getAccount() {
  return getMock().timeAccount
}

function getBalanceSeconds() {
  const account = getAccount()
  return account ? Number(account.balanceSeconds || 0) : 0
}

function pad(num) {
  return num < 10 ? `0${num}` : `${num}`
}

function formatHHMMSS(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return `${pad(h)}:${pad(m)}:${pad(s)}`
}

function formatMinutes(seconds) {
  return `${Math.ceil(Math.max(0, seconds || 0) / 60)} 分钟`
}

function addTime(seconds, title) {
  const account = getAccount()
  const mock = getMock()
  const amount = Math.max(0, Math.floor(seconds || 0))
  account.balanceSeconds = Number(account.balanceSeconds || 0) + amount
  account.totalEarned = Number(account.totalEarned || 0) + amount
  account.updatedAt = '2026-12-12 20:30:00'
  mock.timeLedger.unshift({
    id: Date.now(),
    direction: 1,
    title: title || '观看奖励',
    seconds: amount,
    createdAt: '刚刚'
  })
  return account.balanceSeconds
}

// 播放中每秒调用；不逐秒写流水，避免 mock 数据膨胀
function consumeTick() {
  const account = getAccount()
  account.balanceSeconds = Math.max(0, Number(account.balanceSeconds || 0) - 1)
  account.totalConsumed = Number(account.totalConsumed || 0) + 1
  account.updatedAt = '2026-12-12 20:30:00'
  return account.balanceSeconds
}

function logConsume(seconds, title) {
  const amount = Math.max(0, Math.floor(seconds || 0))
  if (!amount) return
  const account = getAccount()
  getMock().timeLedger.unshift({
    id: Date.now(),
    direction: 2,
    title: title || '观看视频',
    seconds: amount,
    createdAt: '刚刚',
    balanceAfter: account.balanceSeconds
  })
}

function consumeSeconds(seconds, title) {
  const account = getAccount()
  const amount = Math.max(0, Math.floor(seconds || 0))
  if (!amount) return account.balanceSeconds
  account.balanceSeconds = Math.max(0, Number(account.balanceSeconds || 0) - amount)
  account.totalConsumed = Number(account.totalConsumed || 0) + amount
  account.updatedAt = '2026-12-12 20:30:00'
  getMock().timeLedger.unshift({
    id: Date.now(),
    direction: 2,
    title: title || '观看视频',
    seconds: amount,
    createdAt: '刚刚'
  })
  return account.balanceSeconds
}

function getVideoTimeState(video, user) {
  if (!video || Number(video.accessType) !== 1) {
    return { needTime: false, allowed: true, vip: isVip(user), balance: getBalanceSeconds() }
  }
  const vip = isVip(user)
  const balance = getBalanceSeconds()
  // VIP 会员观看 VIP 视频免时长；非 VIP 可用阅读时长观看
  return {
    needTime: !vip,
    vip,
    vipExempt: vip,
    balance,
    allowed: vip || balance > 0
  }
}

function getPrecheck(video, user) {
  const state = getVideoTimeState(video, user)
  if (!state.needTime) {
    return { needTime: false, blocked: false, warn: false, balance: state.balance }
  }
  if (state.vip) {
    return { needTime: false, blocked: false, warn: false, balance: state.balance }
  }
  if (!state.allowed) {
    return {
      needTime: true,
      blocked: true,
      warn: false,
      balance: state.balance,
      shortfall: video.duration || 0,
      message: '阅读时长不足，请先领取时长'
    }
  }
  const shortfall = Math.max(0, Number(video.duration || 0) - state.balance)
  return {
    needTime: true,
    blocked: false,
    warn: shortfall > 0,
    balance: state.balance,
    shortfall,
    message: shortfall > 0
      ? `剩余 ${formatMinutes(state.balance)}，视频 ${formatMinutes(video.duration)}，中途可能需要领取时长`
      : ''
  }
}

function getTasks() {
  return (getMock().timeTasks || []).map(task => Object.assign({}, task, {
    finished: task.completedToday >= task.dailyLimit,
    left: Math.max(0, task.dailyLimit - task.completedToday)
  }))
}

function claimTask(taskId) {
  const task = (getMock().timeTasks || []).find(item => item.id === Number(taskId))
  if (!task) return { ok: false, msg: '任务不存在' }
  if (task.completedToday >= task.dailyLimit) return { ok: false, msg: '今日已完成' }
  task.completedToday += 1
  addTime(task.rewardSeconds, task.title)
  return { ok: true, rewardSeconds: task.rewardSeconds, balance: getBalanceSeconds() }
}

module.exports = {
  getAccount,
  getBalanceSeconds,
  formatHHMMSS,
  formatMinutes,
  addTime,
  consumeTick,
  consumeSeconds,
  logConsume,
  getVideoTimeState,
  getPrecheck,
  getTasks,
  claimTask,
  isVip
}
