const app = getApp()
const api = require('../../utils/api')
const config = require('../../config/index')

Page({
  data: {
    username: '',
    nickname: '',
    phone: '',
    phoneVerified: false,
    phoneInput: '',
    loading: true,
    saving: false,
    error: ''
  },

  onShow() {
    this.loadProfile()
  },

  loadProfile() {
    if (config.USE_MOCK) {
      const user = app.globalData.userInfo || {}
      this.setData({
        username: user.username || `u${user.id || 1}`,
        nickname: user.nickname || '',
        phone: user.phone || '',
        phoneVerified: !!user.phoneVerified,
        phoneInput: user.phone || '',
        loading: false,
        error: ''
      })
      return
    }
    this.setData({ loading: true, error: '' })
    api.request('/user/me')
      .then(data => {
        const user = (data && data.user) || {}
        this.setData({
          username: user.username || '',
          nickname: user.nickname || '',
          phone: user.phone || '',
          phoneVerified: !!user.phoneVerified,
          phoneInput: user.phone || '',
          loading: false
        })
      })
      .catch(err => {
        this.setData({ loading: false, error: (err && err.msg) || '资料加载失败' })
      })
  },

  onPhoneInput(e) {
    this.setData({ phoneInput: e.detail.value })
  },

  savePhone() {
    if (this.data.saving) return
    const phone = String(this.data.phoneInput || '').trim()
    if (phone && !/^1[3-9]\d{9}$/.test(phone.replace(/[\s-]/g, '').replace(/^\+?86/, ''))) {
      wx.showToast({ title: '请输入正确的 11 位手机号', icon: 'none' })
      return
    }
    if (config.USE_MOCK) {
      const user = app.globalData.userInfo
      if (user) user.phone = phone
      this.setData({ phone, phoneVerified: false })
      wx.showToast({ title: '已保存（演示）', icon: 'success' })
      return
    }
    this.setData({ saving: true })
    api.request('/user/me', { method: 'PUT', data: { phone } })
      .then(data => {
        const user = (data && data.user) || {}
        this.setData({
          phone: user.phone || '',
          phoneVerified: !!user.phoneVerified,
          phoneInput: user.phone || '',
          saving: false
        })
        wx.showToast({ title: '手机号已保存', icon: 'success' })
        return app.refreshRemote()
      })
      .catch(err => {
        this.setData({ saving: false })
        wx.showToast({ title: (err && err.msg) || '保存失败', icon: 'none' })
      })
  },

  copyUsername() {
    if (!this.data.username) return
    wx.setClipboardData({
      data: this.data.username,
      success: () => wx.showToast({ title: '用户名已复制', icon: 'success' })
    })
  }
})
