const app = getApp()
const access = require('../../utils/access')
const feature = require('../../utils/feature')
const config = require('../../config/index')
const api = require('../../utils/api')

Page({
  data: {
    user: {},
    plans: [],
    selectedIndex: 0,
    vipStatus: {},
    isVip: false
  },

  onShow() {
    if (!feature.isPaymentEnabled()) {
      wx.showToast({ title: 'VIP 入口暂未开放', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 600)
      return
    }
    const user = app.globalData.userInfo
    const plans = (app.globalData.mock.products || [])
      .filter(p => p.type === 1 && p.status !== 0)
      .sort((a, b) => a.price - b.price)
    this.setData({
      user,
      plans,
      selectedIndex: Math.min(this.data.selectedIndex, Math.max(0, plans.length - 1)),
      vipStatus: access.getVipStatus(user),
      isVip: access.getVipStatus(user).active
    })
  },

  selectPlan(e) {
    this.setData({ selectedIndex: Number(e.currentTarget.dataset.index) })
  },

  buy() {
    const plan = this.data.plans[this.data.selectedIndex]
    if (!plan) return
    wx.showModal({
      title: '模拟支付',
      content: `确认支付 ¥${access.formatPrice(plan.price)} 开通「${plan.title}」吗？演示环境不会真实扣款。`,
      confirmText: '确认支付',
      confirmColor: '#f37b1d',
      success: (res) => {
        if (!res.confirm) return
        if (!config.USE_MOCK) {
          wx.showLoading({ title: '支付中...', mask: true })
          api.request('/orders', { method: 'POST', data: { productId: plan.id } })
            .then(order => api.request(`/orders/${order.orderNo}/pay`, { method: 'POST' }))
            .then(() => app.refreshRemote())
            .then(() => {
              wx.hideLoading()
              this.onShow()
              wx.showToast({ title: 'VIP 已开通', icon: 'success' })
            })
            .catch(err => {
              wx.hideLoading()
              wx.showToast({ title: (err && err.msg) || '开通失败', icon: 'none' })
            })
          return
        }
        access.activateVip(plan.durationDays, plan)
        const status = access.getVipStatus(app.globalData.userInfo)
        this.setData({ vipStatus: status, isVip: status.active })
        wx.showToast({ title: 'VIP 已开通（演示）', icon: 'success' })
      }
    })
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
