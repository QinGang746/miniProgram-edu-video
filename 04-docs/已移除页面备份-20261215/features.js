const app = getApp()
const feature = require('../../utils/feature')
const config = require('../../config/index')
const api = require('../../utils/api')

Page({
  data: {
    flags: [],
    activeKey: 'ai_solver',
    whitelist: {},
    userOptions: [],
    roleOptions: [
      { id: 1, name: '学生' },
      { id: 2, name: '老师' },
      { id: 9, name: '管理员' }
    ],
    gradeOptions: []
  },

  onLoad() {
    if (!config.SHOW_FEATURE_SWITCH) {
      wx.showModal({
        title: '功能暂未开放',
        content: '功能开关入口已隐藏。',
        showCancel: false,
        success: () => wx.navigateBack()
      })
      return
    }
    if (app.globalData.userInfo.role !== 9) {
      wx.showModal({
        title: '无权限',
        content: '功能开关仅管理员可见。',
        showCancel: false,
        success: () => wx.navigateBack()
      })
      return
    }
    const activeKey = (app.globalData.mock.featureFlags[0] || {}).key || 'ai_solver'
    this.setData({ activeKey })
    this.refresh()
  },

  refresh() {
    const mock = app.globalData.mock
    const flags = (mock.featureFlags || []).map(item => Object.assign({}, item))
    const activeKey = this.data.activeKey
    const wl = feature.getWhitelist(activeKey) || { userIds: [], roles: [], grades: [], status: 1 }
    const users = []
    Object.keys(mock.users).forEach(key => {
      const u = mock.users[key]
      if (!users.find(item => item.id === u.id)) {
        users.push({ id: u.id, name: u.nickname, roleName: u.roleName, selected: (wl.userIds || []).indexOf(u.id) > -1 })
      }
    })
    const roles = this.data.roleOptions.map(item => Object.assign({}, item, {
      selected: (wl.roles || []).indexOf(item.id) > -1
    }))
    const gradeOptions = mock.grades.map(item => Object.assign({}, item, {
      selected: (wl.grades || []).indexOf(item.grade) > -1
    }))
    this.setData({
      flags,
      whitelist: wl,
      userOptions: users,
      roleOptions: roles,
      gradeOptions
    })
  },

  selectFlag(e) {
    this.setData({ activeKey: e.currentTarget.dataset.key }, () => this.refresh())
  },

  toggleFlag(e) {
    const key = e.currentTarget.dataset.key
    const isPayment = key === 'payment_enabled'
    const enabled = !!e.detail.value
    if (!config.USE_MOCK) {
      api.request(`/admin/features/${key}`, { method: 'PUT', data: { enabled } })
        .then(() => app.refreshRemote())
        .then(() => {
          wx.showToast({ title: isPayment ? (enabled ? '已显示入口' : '已隐藏入口') : (enabled ? '已开启' : '已关闭，仅白名单可用'), icon: 'none' })
          this.onRemoteData()
        })
        .catch(err => wx.showToast({ title: (err && err.msg) || '操作失败', icon: 'none' }))
      return
    }
    feature.toggleFeature(key, enabled)
    this.refresh()
    wx.showToast({ title: isPayment ? (enabled ? '已显示入口' : '已隐藏入口') : (enabled ? '已开启' : '已关闭，仅白名单可用'), icon: 'none' })
  },

  toggleUser(e) {
    const id = Number(e.currentTarget.dataset.id)
    if (!config.USE_MOCK) {
      const wl = feature.getWhitelist(this.data.activeKey) || { userIds: [] }
      this.toggleWhitelist(1, id, (wl.userIds || []).indexOf(id) > -1)
      return
    }
    const wl = feature.getWhitelist(this.data.activeKey)
    if (!wl) return
    const ids = (wl.userIds || []).slice()
    const index = ids.indexOf(id)
    if (index > -1) ids.splice(index, 1)
    else ids.push(id)
    feature.updateWhitelist(this.data.activeKey, { userIds: ids })
    this.refresh()
  },

  toggleRole(e) {
    const id = Number(e.currentTarget.dataset.id)
    if (!config.USE_MOCK) {
      const wl = feature.getWhitelist(this.data.activeKey) || { roles: [] }
      this.toggleWhitelist(2, id, (wl.roles || []).indexOf(id) > -1)
      return
    }
    const wl = feature.getWhitelist(this.data.activeKey)
    if (!wl) return
    const roles = (wl.roles || []).slice()
    const index = roles.indexOf(id)
    if (index > -1) roles.splice(index, 1)
    else roles.push(id)
    feature.updateWhitelist(this.data.activeKey, { roles })
    this.refresh()
  },

  toggleGrade(e) {
    const grade = Number(e.currentTarget.dataset.grade)
    if (!config.USE_MOCK) {
      const wl = feature.getWhitelist(this.data.activeKey) || { grades: [] }
      this.toggleWhitelist(3, grade, (wl.grades || []).indexOf(grade) > -1)
      return
    }
    const wl = feature.getWhitelist(this.data.activeKey)
    if (!wl) return
    const grades = (wl.grades || []).slice()
    const index = grades.indexOf(grade)
    if (index > -1) grades.splice(index, 1)
    else grades.push(grade)
    feature.updateWhitelist(this.data.activeKey, { grades })
    this.refresh()
  },

  toggleWhitelist(scopeType, scopeValue, selected) {
    const key = this.data.activeKey
    api.request(`/admin/features/${key}`)
      .then(detail => {
        const item = (detail.whitelist || []).find(w => w.scopeType === scopeType && String(w.scopeValue) === String(scopeValue))
        if (selected && item) {
          return api.request(`/admin/features/${key}/whitelist/${item.id}`, { method: 'DELETE' })
        }
        if (!selected) {
          return api.request(`/admin/features/${key}/whitelist`, {
            method: 'POST', data: { scopeType, scopeValue: String(scopeValue) }
          })
        }
      })
      .then(() => app.refreshRemote())
      .then(() => this.onRemoteData())
      .catch(err => wx.showToast({ title: (err && err.msg) || '操作失败', icon: 'none' }))
  },

  goSolve() {
    wx.navigateTo({ url: '/pages/ai/solve' })
  }

,
  onRemoteData() {
    this.refresh()
  }
})
