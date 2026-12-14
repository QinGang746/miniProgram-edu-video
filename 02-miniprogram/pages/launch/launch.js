const app = getApp()
const config = require('../../config/index')

Page({
  data: {
    firstTime: true
  },

  onLoad() {
    const seen = wx.getStorageSync('launchShown')
    this.setData({ firstTime: !seen })
    if (seen) {
      // 非首次不再展示动画，直接进入
      this.enter()
      return
    }
    this.timer = setTimeout(() => this.enter(), 1900)
  },

  onUnload() {
    if (this.timer) clearTimeout(this.timer)
  },

  async enter() {
    wx.setStorageSync('launchShown', true)
    if (!config.USE_MOCK) {
      let ok = false
      try { ok = await app.whenReady() } catch (err) { ok = false }
      const user = app.globalData.userInfo
      if (ok && user && user.profileCompleted) {
        wx.setStorageSync('mockProfileDone', true)
        wx.switchTab({ url: '/pages/index/index' })
        return
      }
      if (ok) {
        wx.redirectTo({ url: '/pages/register/register?first=1' })
        return
      }
    }
    const profileDone = wx.getStorageSync('mockProfileDone')
    if (!profileDone) {
      wx.redirectTo({ url: '/pages/register/register?first=1' })
      return
    }
    wx.switchTab({ url: '/pages/index/index' })
  },

  skip() {
    if (this.timer) clearTimeout(this.timer)
    wx.setStorageSync('launchShown', true)
    wx.setStorageSync('mockProfileDone', true)
    wx.switchTab({ url: '/pages/index/index' })
  }
})
