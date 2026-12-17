const app = getApp()
const api = require('../../utils/api')
const config = require('../../config/index')

Page({
  data: {
    code: '',
    displayCode: '--- ---',
    refreshMinutes: 10,
    remainingSeconds: 0,
    remainingText: '--:--',
    loading: true,
    error: ''
  },

  onShow() {
    this.fetchCode()
  },

  onHide() {
    this.clearTimer()
  },

  onUnload() {
    this.clearTimer()
  },

  clearTimer() {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  },

  formatRemaining(seconds) {
    const s = Math.max(0, Number(seconds) || 0)
    const m = Math.floor(s / 60)
    const r = s % 60
    return `${m < 10 ? '0' : ''}${m}:${r < 10 ? '0' : ''}${r}`
  },

  fetchCode() {
    if (config.USE_MOCK) {
      // 本地静态原型兜底
      this.applyCode({ code: '123456', displayCode: '123 456', refreshMinutes: 10, remainingSeconds: 600 })
      return
    }
    this.setData({ loading: true, error: '' })
    api.request('/auth/login-code')
      .then(data => this.applyCode(data))
      .catch(err => {
        this.setData({ loading: false, error: (err && err.msg) || '验证码获取失败，请稍后重试' })
      })
  },

  applyCode(data) {
    const remaining = Math.max(0, Number(data && data.remainingSeconds) || 600)
    this.setData({
      code: data.code || '',
      displayCode: data.displayCode || (String(data.code || '').slice(0, 3) + ' ' + String(data.code || '').slice(3)),
      refreshMinutes: Number(data.refreshMinutes) || Math.round((Number(data.stepSeconds) || 600) / 60),
      remainingSeconds: remaining,
      remainingText: this.formatRemaining(remaining),
      loading: false,
      error: ''
    })
    this.startCountdown()
  },

  startCountdown() {
    this.clearTimer()
    this.timer = setInterval(() => {
      const next = this.data.remainingSeconds - 1
      if (next <= 0) {
        this.fetchCode()
        return
      }
      this.setData({
        remainingSeconds: next,
        remainingText: this.formatRemaining(next)
      })
    }, 1000)
  },

  copyCode() {
    if (!this.data.code) return
    wx.setClipboardData({
      data: this.data.code,
      success: () => wx.showToast({ title: '验证码已复制', icon: 'success' })
    })
  },

  refreshNow() {
    this.fetchCode()
  }
})
