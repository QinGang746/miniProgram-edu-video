// AI 功能开关/白名单辅助（静态 UI 原型）
// 真实环境由服务端 featureGuard 校验，前端隐藏只是体验。
function getMock() {
  return getApp().globalData.mock
}

function getUser() {
  return getApp().globalData.userInfo
}

function getFlag(key) {
  return (getMock().featureFlags || []).find(item => item.key === key) || null
}

function getWhitelist(key) {
  return (getMock().featureWhitelist || []).find(item => item.featureKey === key) || null
}

function isFeatureEnabled(key, user) {
  const flag = getFlag(key)
  if (!flag) return false
  if (flag.enabled) return true
  const u = user || getUser()
  // 管理员始终可进入，便于配置和验收
  if (Number(u.role) === 9) return true
  const wl = getWhitelist(key)
  if (!wl || wl.status === 0) return false
  if ((wl.userIds || []).indexOf(Number(u.id)) > -1) return true
  if ((wl.roles || []).indexOf(Number(u.role)) > -1) return true
  if (u.grade && (wl.grades || []).indexOf(Number(u.grade)) > -1) return true
  return false
}

function toggleFeature(key, enabled) {
  const flag = getFlag(key)
  if (!flag) return
  flag.enabled = !!enabled
  flag.updatedAt = '2026-12-12 20:30:00'
}

function updateWhitelist(key, patch) {
  let wl = getWhitelist(key)
  if (!wl) {
    wl = { featureKey: key, userIds: [], roles: [], grades: [], status: 1 }
    getMock().featureWhitelist.push(wl)
  }
  Object.assign(wl, patch)
  return wl
}

function isPaymentEnabled() {
  const flag = getFlag('payment_enabled')
  return !!(flag && Number(flag.enabled) === 1)
}

module.exports = {
  getFlag,
  getWhitelist,
  isFeatureEnabled,
  isPaymentEnabled,
  toggleFeature,
  updateWhitelist
}
