const app = getApp()
const access = require('../../utils/access')
const feature = require('../../utils/feature')

Page({
  data: {
    list: [],
    vipStatus: {}
  },

  onShow() {
    if (!feature.isPaymentEnabled()) {
      wx.showToast({ title: '购买入口暂未开放', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 600)
      return
    }
    this.loadData()
  },

  loadData() {
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const list = (mock.entitlements || [])
      .filter(e => e.userId === user.id && e.status === 1)
      .map(e => {
        if (e.type === 1) {
          return {
            id: e.id,
            typeText: 'VIP',
            typeClass: 'bg-orange',
            title: '全站 VIP',
            desc: e.expireAt ? `有效期至 ${e.expireAt.slice(0, 10)}` : '永久有效',
            target: 'vip'
          }
        }
        if (e.type === 2) {
          const course = mock.courses.find(c => c.id === e.refId)
          return {
            id: e.id,
            typeText: '系列',
            typeClass: 'bg-purple',
            title: course ? course.title : '系列课程',
            desc: '系列课程 · 永久解锁',
            target: 'course',
            targetId: e.refId
          }
        }
        const video = mock.videos.find(v => v.id === e.refId)
        return {
          id: e.id,
          typeText: '单视频',
          typeClass: 'bg-blue',
          title: video ? video.title : '单个视频',
          desc: '单个视频 · 永久解锁',
          target: 'video',
          targetId: e.refId
        }
      })
    this.setData({
      list,
      vipStatus: access.getVipStatus(user)
    })
  },

  goItem(e) {
    const index = Number(e.currentTarget.dataset.index)
    const item = this.data.list[index]
    if (!item) return
    if (item.target === 'vip') {
      wx.navigateTo({ url: '/pages/vip/vip' })
    } else if (item.target === 'course') {
      wx.navigateTo({ url: `/pages/course/detail?id=${item.targetId}` })
    } else if (item.target === 'video') {
      wx.navigateTo({ url: `/pages/video/play?id=${item.targetId}` })
    }
  },

  goVip() {
    wx.navigateTo({ url: '/pages/vip/vip' })
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
