Page({
  data: {
    version: '0.4.0',
    date: '2026-12-12'
  },

  copyContact() {
    wx.setClipboardData({
      data: 'weChat-edu-video',
      success: () => wx.showToast({ title: '已复制项目标识', icon: 'none' })
    })
  }
})
