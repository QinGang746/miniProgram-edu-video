const db = require('../db')
const { toDate } = require('../utils/date')

const ACCESS_TEXT = { 0: '免费', 1: 'VIP', 2: '系列', 3: '单买' }
const ACCESS_CLASS = { 0: 'bg-green', 1: 'bg-orange', 2: 'bg-purple', 3: 'bg-blue' }

function isVip(user) {
  if (!user || !user.vip_expire_at) return false
  const expire = toDate(user.vip_expire_at)
  return !!expire && expire.getTime() > Date.now()
}

async function getBalance(userId) {
  const row = await db.one('SELECT balance_seconds FROM weChat_time_account WHERE user_id = ?', [userId])
  return row ? Number(row.balance_seconds || 0) : 0
}

async function getProduct(type, refId) {
  return db.one(
    'SELECT * FROM weChat_product WHERE type = ? AND ref_id = ? AND status = 1 ORDER BY sort ASC, id ASC LIMIT 1',
    [type, refId || 0]
  )
}

async function hasEntitlement(userId, type, refId) {
  const row = await db.one(
    `SELECT id FROM weChat_entitlement
      WHERE user_id = ? AND type = ? AND ref_id = ? AND status = 1
        AND (expire_at IS NULL OR expire_at > NOW())
      LIMIT 1`,
    [userId, type, refId || 0]
  )
  return !!row
}

function isOwner(user, video) {
  if (!user) return false
  if (Number(user.role) === 9) return true
  return Number(user.role) === 2
    && Number(user.audit_status) === 2
    && Number(video.teacher_id) === Number(user.id)
}

async function getVideoAccess(user, video) {
  const type = Number(video.access_type || 0)
  const owner = isOwner(user, video)
  const vip = isVip(user)
  const base = {
    accessType: type,
    accessText: ACCESS_TEXT[type] || ACCESS_TEXT[0],
    accessClass: ACCESS_CLASS[type] || ACCESS_CLASS[0],
    owner,
    isVip: vip
  }

  if (owner) {
    return { ...base, locked: false, allowed: true, timeRequired: false, vipExempt: vip, reason: '老师/管理员可直接观看', product: null }
  }
  if (type === 0) {
    return { ...base, locked: false, allowed: true, timeRequired: false, vipExempt: vip, reason: '免费视频', product: null }
  }
  if (type === 1) {
    if (vip) {
      return { ...base, locked: false, allowed: true, timeRequired: false, vipExempt: true, reason: 'VIP 会员免阅读时长', product: null }
    }
    const balance = await getBalance(user.id)
    if (balance > 0) {
      return { ...base, locked: false, allowed: true, timeRequired: true, vipExempt: false, balance, reason: '阅读时长观看', product: null }
    }
    return { ...base, locked: true, allowed: false, timeRequired: true, vipExempt: false, balance: 0, reason: 'VIP 视频需要阅读时长', product: null, cta: '去领阅读时长' }
  }

  const refId = type === 2 ? video.course_id : video.id
  const product = await getProduct(type, refId)
  const free = product && Number(product.price) === 0
  const owned = await hasEntitlement(user.id, type, refId)
  const allowed = !!free || owned
  return {
    ...base,
    locked: !allowed,
    allowed,
    timeRequired: false,
    vipExempt: false,
    reason: free ? '免费内容' : owned ? '已购买' : (type === 2 ? '需购买系列课程' : '需购买单个视频'),
    product: product ? {
      id: Number(product.id),
      type: Number(product.type),
      refId: Number(product.ref_id),
      title: product.title,
      price: Number(product.price),
      originalPrice: Number(product.original_price),
      durationDays: Number(product.duration_days)
    } : null,
    canBuy: !!product,
    cta: product ? (type === 2 ? '购买系列' : '购买本视频') : '商品未配置'
  }
}

async function decorateVideos(user, rows) {
  const list = []
  for (const row of rows) {
    const access = await getVideoAccess(user, row)
    const video = require('../utils/serialize').toVideo(row)
    list.push({ ...video, access, locked: access.locked, accessText: access.accessText, accessClass: access.accessClass })
  }
  return list
}

module.exports = {
  ACCESS_TEXT,
  ACCESS_CLASS,
  isVip,
  getBalance,
  getProduct,
  hasEntitlement,
  isOwner,
  getVideoAccess,
  decorateVideos
}
