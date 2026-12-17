const app = getApp()
const config = require('../../config/index')
const api = require('../../utils/api')

Page({
  data: {
    code: '',
    demoCodes: [
      { code: 'P6R3W8', name: '初二（3）班物理' },
      { code: 'M3K8Q2', name: '初二（3）班数学（已加入）' }
    ]
  },

  onLoad() {
    if (app.globalData.userInfo.roleKey !== 'student') {
      wx.showModal({
        title: '无权限',
        content: '只有学生账号可以加入班级。',
        showCancel: false,
        success: () => wx.navigateBack()
      })
    }
  },

  onInput(e) {
    this.setData({ code: e.detail.value.toUpperCase() })
  },

  useDemo(e) {
    this.setData({ code: e.currentTarget.dataset.code })
  },

  join() {
    const code = (this.data.code || '').trim().toUpperCase()
    if (code.length !== 6) {
      wx.showToast({ title: '请输入 6 位邀请码', icon: 'none' })
      return
    }
    if (!config.USE_MOCK) {
      wx.showLoading({ title: '正在加入...', mask: true })
      api.request('/classes/join', { method: 'POST', data: { inviteCode: code } })
        .then(data => app.refreshRemote().then(() => data))
        .then(data => {
          wx.hideLoading()
          wx.showToast({ title: '加入成功', icon: 'success' })
          setTimeout(() => wx.redirectTo({ url: `/pages/class/detail?id=${data.classId}` }), 600)
        })
        .catch(err => {
          wx.hideLoading()
          wx.showToast({ title: (err && err.msg) || '加入失败', icon: 'none' })
        })
      return
    }
    const mock = app.globalData.mock
    const target = mock.classes.find(c => c.inviteCode === code && c.status === 1)
    if (!target) {
      wx.showToast({ title: '邀请码不存在或班级已归档', icon: 'none' })
      return
    }
    if (target.joined) {
      wx.showToast({ title: '你已经加入这个班级了', icon: 'none' })
      return
    }

    wx.showLoading({ title: '正在加入...', mask: true })
    setTimeout(() => {
      wx.hideLoading()
      target.joined = true
      target.memberCount += 1
      wx.showToast({ title: '加入成功', icon: 'success' })
      setTimeout(() => {
        wx.redirectTo({ url: `/pages/class/detail?id=${target.id}` })
      }, 700)
    }, 600)
  },

  scanCode() {
    wx.showToast({ title: '扫码加入将在接口阶段接入', icon: 'none' })
  }
})
