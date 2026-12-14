const time = require('./time')
const { nextId } = require('./id')

// 视频权益/模拟支付辅助（静态 UI 原型）
// 真实环境由服务端校验订单/权益，客户端只负责展示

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

function pad(num) {
  return num < 10 ? `0${num}` : `${num}`
}

function formatDateTime(date) {
  const d = date instanceof Date ? date : new Date(date)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function formatDate(date) {
  const d = date instanceof Date ? date : new Date(date)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function isVip(user) {
  const u = user || getUser()
  const expire = parseDate(u.vipExpireAt)
  return !!expire && expire.getTime() > Date.now()
}

function hasEntitlement(user, type, refId) {
  const u = user || getUser()
  const now = Date.now()
  return getMock().entitlements.some(item => {
    if (item.userId !== u.id || item.type !== type || item.refId !== Number(refId) || item.status !== 1) return false
    if (!item.expireAt) return true
    const expire = parseDate(item.expireAt)
    return !!expire && expire.getTime() > now
  })
}

function isOwner(video, user) {
  const u = user || getUser()
  if (u.role === 9) return true
  return u.role === 2 && Number(u.auditStatus) === 2 && Number(video.teacherId) === Number(u.id)
}

function getProduct(type, refId) {
  const products = getMock().products || []
  return products.find(item =>
    item.type === type &&
    item.refId === Number(refId || 0) &&
    item.status !== 0
  ) || null
}

function getVipProduct() {
  const products = (getMock().products || []).filter(item => item.type === 1 && item.status !== 0)
  return products.sort((a, b) => a.price - b.price)[0] || null
}

function formatPrice(price) {
  if (price === null || price === undefined || price === '') return ''
  return Number(price) % 1 === 0 ? String(price) : Number(price).toFixed(1)
}

function getVideoAccess(video, user) {
  const u = user || getUser()
  if (isOwner(video, u)) {
    return { locked: false, owner: true, accessText: video.accessText, accessClass: video.accessClass }
  }
  if (video.accessType === 0) {
    return { locked: false, accessText: '免费', accessClass: 'bg-green' }
  }
  if (video.accessType === 1) {
    // VIP 会员免阅读时长；非 VIP 用阅读时长观看
    const state = time.getVideoTimeState(video, u)
    return {
      locked: !state.allowed,
      accessText: 'VIP',
      accessClass: 'bg-orange',
      reason: state.vip
        ? 'VIP 会员免阅读时长'
        : (state.allowed ? '阅读时长观看' : '阅读时长不足'),
      product: null,
      cta: state.allowed ? '' : '去领阅读时长',
      timeRequired: !state.vip,
      vipExempt: state.vip,
      useTime: !state.vip,
      unlockTarget: 'time'
    }
  }
  if (video.accessType === 2) {
    const product = getProduct(2, video.courseId)
    const freeSeries = product && Number(product.price) === 0
    return {
      locked: !freeSeries && !hasEntitlement(u, 2, video.courseId),
      accessText: freeSeries ? '免费系列' : '系列',
      accessClass: freeSeries ? 'bg-green' : 'bg-purple',
      reason: freeSeries ? '' : (product ? '系列课程' : '系列商品未配置'),
      product,
      canBuy: !!product,
      cta: freeSeries ? '' : (product ? `购买系列 ¥${formatPrice(product.price)}` : '商品未配置')
    }
  }
  if (video.accessType === 3) {
    const product = getProduct(3, video.id)
    const freeSingle = product && Number(product.price) === 0
    return {
      locked: !freeSingle && !hasEntitlement(u, 3, video.id),
      accessText: freeSingle ? '免费单课' : '单买',
      accessClass: freeSingle ? 'bg-green' : 'bg-blue',
      reason: freeSingle ? '' : (product ? '单个视频' : '单视频商品未配置'),
      product,
      canBuy: !!product,
      cta: freeSingle ? '' : (product ? `购买本视频 ¥${formatPrice(product.price)}` : '商品未配置')
    }
  }
  return { locked: false, accessText: video.accessText, accessClass: video.accessClass }
}

function decorateVideo(video, user) {
  const access = getVideoAccess(video, user)
  return Object.assign({}, video, {
    locked: access.locked,
    owner: access.owner,
    timeRequired: !!access.timeRequired,
    vipExempt: !!access.vipExempt,
    accessText: access.accessText || video.accessText,
    accessClass: access.accessClass || video.accessClass,
    unlockReason: access.reason || '',
    unlockCta: access.cta || '',
    unlockPrice: access.product ? access.product.price : ''
  })
}

function addOrder(type, refId, amount, title, productId) {
  const mock = getMock()
  const user = getUser()
  const now = new Date()
  const order = {
    id: nextId(),
    orderNo: `MOCK${nextId()}`,
    userId: user.id,
    productId: productId || 0,
    productType: type,
    refId: refId || 0,
    title: title || '模拟支付',
    amount: Number(amount || 0),
    status: 1,
    createdAt: formatDateTime(now),
    paidAt: formatDateTime(now)
  }
  mock.orders.unshift(order)
  return order
}

function grantEntitlement(type, refId, expireAt, orderId) {
  const mock = getMock()
  const user = getUser()
  const ref = Number(refId || 0)
  // 同一用户同一权益只保留一条，续费/重复购买时更新有效期
  const existing = mock.entitlements.find(item =>
    item.userId === user.id && item.type === type && Number(item.refId || 0) === ref
  )
  if (existing) {
    existing.orderId = orderId || existing.orderId
    existing.startAt = formatDateTime(new Date())
    existing.expireAt = expireAt || null
    existing.status = 1
    return existing
  }
  return mock.entitlements.unshift({
    id: nextId(),
    userId: user.id,
    type,
    refId: refId || 0,
    orderId: orderId || null,
    startAt: formatDateTime(new Date()),
    expireAt: expireAt || null,
    status: 1
  })
}

function activateVip(days, product) {
  const user = getUser()
  const now = new Date()
  const current = parseDate(user.vipExpireAt)
  const base = current && current.getTime() > now.getTime() ? current : now
  const expire = new Date(base.getTime() + Number(days || 30) * 24 * 60 * 60 * 1000)
  user.vipExpireAt = formatDateTime(expire)
  const order = addOrder(1, 0, product ? product.price : 0, product ? product.title : 'VIP', product ? product.id : 0)
  grantEntitlement(1, 0, user.vipExpireAt, order.id)
  return user.vipExpireAt
}

function unlockVideo(video) {
  if (video.accessType === 1) {
    const product = getVipProduct()
    activateVip(product ? product.durationDays : 30, product)
    return { ok: true }
  }
  if (video.accessType === 2) {
    const product = getProduct(2, video.courseId)
    if (!product) return { ok: false, msg: '系列商品未配置，无法购买' }
    const order = addOrder(2, video.courseId, product.price, product.title, product.id)
    grantEntitlement(2, video.courseId, null, order.id)
    return { ok: true }
  }
  if (video.accessType === 3) {
    const product = getProduct(3, video.id)
    if (!product) return { ok: false, msg: '单视频商品未配置，无法购买' }
    const order = addOrder(3, video.id, product.price, product.title, product.id)
    grantEntitlement(3, video.id, null, order.id)
    return { ok: true }
  }
  return { ok: false, msg: '该视频无需购买' }
}

function getVipStatus(user) {
  const u = user || getUser()
  const expire = parseDate(u.vipExpireAt)
  if (!expire || expire.getTime() <= Date.now()) {
    return { active: false, expireText: '', daysLeft: 0 }
  }
  const daysLeft = Math.max(1, Math.ceil((expire.getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
  return { active: true, expireText: formatDate(expire), daysLeft }
}

module.exports = {
  isVip,
  hasEntitlement,
  isOwner,
  getProduct,
  getVipProduct,
  formatPrice,
  getVideoAccess,
  decorateVideo,
  activateVip,
  unlockVideo,
  getVipStatus,
  formatDate,
  formatDateTime
}
