// 支付/购买入口开关辅助：服务端返回 payment_enabled 后控制前端购买入口展示
function getMock() {
  return getApp().globalData.mock
}

function getFlag(key) {
  return (getMock().featureFlags || []).find(item => item.key === key) || null
}

function isPaymentEnabled() {
  const flag = getFlag('payment_enabled')
  return !!(flag && Number(flag.enabled) === 1)
}

module.exports = {
  getFlag,
  isPaymentEnabled
}
