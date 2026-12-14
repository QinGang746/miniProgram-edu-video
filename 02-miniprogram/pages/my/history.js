const app = getApp()

Page({
  data: {
    list: []
  },

  onShow() {
    this.setData({ list: app.globalData.mock.learningHistory })
  },

  goVideo(e) {
    wx.navigateTo({ url: `/pages/video/play?id=${e.currentTarget.dataset.id}` })
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
