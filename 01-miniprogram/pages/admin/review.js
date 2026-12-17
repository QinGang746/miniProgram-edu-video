const app = getApp()
const config = require('../../config/index')
const api = require('../../utils/api')

Page({
  data: {
    filter: 'pending',
    tabs: [],
    allTeachers: [],
    list: [],
    stats: { pending: 0, approved: 0, rejected: 0 },
    modalVisible: false,
    rejectIndex: -1,
    rejectReason: ''
  },

  onLoad() {
    const viewRole = app.getViewRole ? app.getViewRole() : app.globalData.userInfo.roleKey
    if (app.globalData.userInfo.roleKey !== 'admin' || viewRole !== 'admin') {
      wx.showModal({
        title: '无权限',
        content: '老师审核仅管理员模式可用，请前往「我的」切换为管理员模式。',
        showCancel: false,
        success: () => wx.navigateBack()
      })
      return
    }
    const allTeachers = app.globalData.mock.pendingTeachers.map(t => Object.assign({}, t))
    this.setData({ allTeachers }, () => this.recalc())
  },

  recalc() {
    const { allTeachers, filter } = this.data
    const pending = allTeachers.filter(t => t.status === 1).length
    const approved = allTeachers.filter(t => t.status === 2).length
    const rejected = allTeachers.filter(t => t.status === 3).length
    const list = filter === 'all'
      ? allTeachers
      : allTeachers.filter(t => (filter === 'pending' ? t.status === 1 : filter === 'approved' ? t.status === 2 : t.status === 3))
    const tabs = [
      { key: 'pending', name: `待审核 ${pending}` },
      { key: 'approved', name: `已通过 ${approved}` },
      { key: 'rejected', name: `已驳回 ${rejected}` },
      { key: 'all', name: '全部' }
    ]
    this.setData({ list, tabs, stats: { pending, approved, rejected } })
  },

  selectFilter(e) {
    this.setData({ filter: e.currentTarget.dataset.key }, () => this.recalc())
  },

  approve(e) {
    const id = Number(e.currentTarget.dataset.id)
    const target = this.data.allTeachers.find(t => t.id === id)
    if (!target) return
    wx.showModal({
      title: '通过审核',
      content: `确认通过「${target.name} · ${target.subjectName}」的老师申请吗？通过后即可上传视频、创建班级。`,
      success: (res) => {
        if (!res.confirm) return
        if (!config.USE_MOCK) {
          api.request(`/admin/teachers/${id}/audit`, { method: 'POST', data: { status: 2, remark: '' } })
            .then(() => app.refreshRemote())
            .then(() => {
              wx.showToast({ title: '已通过', icon: 'success' })
              this.onRemoteData()
            })
            .catch(err => wx.showToast({ title: (err && err.msg) || '操作失败', icon: 'none' }))
          return
        }
        const allTeachers = this.data.allTeachers.map(t => t.id === id
          ? Object.assign({}, t, {
              status: 2,
              statusText: '已通过',
              statusClass: 'bg-green',
              remark: ''
            })
          : t)
        const base = app.globalData.mock.pendingTeachers.find(t => t.id === id)
        if (base) {
          base.status = 2
          base.statusText = '已通过'
          base.statusClass = 'bg-green'
          base.remark = ''
        }
        this.setData({ allTeachers }, () => {
          this.recalc()
          wx.showToast({ title: '已通过（演示）', icon: 'success' })
        })
      }
    })
  },

  openReject(e) {
    this.setData({
      modalVisible: true,
      rejectIndex: Number(e.currentTarget.dataset.index),
      rejectReason: ''
    })
  },

  closeReject() {
    this.setData({ modalVisible: false })
  },

  onReasonInput(e) {
    this.setData({ rejectReason: e.detail.value })
  },

  submitReject() {
    if (!this.data.rejectReason.trim()) {
      wx.showToast({ title: '请填写驳回原因', icon: 'none' })
      return
    }
    const target = this.data.list[this.data.rejectIndex]
    if (!target) return
    if (!config.USE_MOCK) {
      api.request(`/admin/teachers/${target.id}/audit`, {
        method: 'POST', data: { status: 3, remark: this.data.rejectReason.trim() }
      }).then(() => app.refreshRemote())
        .then(() => {
          wx.showToast({ title: '已驳回', icon: 'none' })
          this.setData({ modalVisible: false })
          this.onRemoteData()
        })
        .catch(err => wx.showToast({ title: (err && err.msg) || '操作失败', icon: 'none' }))
      return
    }
    const allTeachers = this.data.allTeachers.map(t => t.id === target.id
      ? Object.assign({}, t, {
          status: 3,
          statusText: '已驳回',
          statusClass: 'bg-gray',
          remark: this.data.rejectReason
        })
      : t)
    const base = app.globalData.mock.pendingTeachers.find(t => t.id === target.id)
    if (base) {
      base.status = 3
      base.statusText = '已驳回'
      base.statusClass = 'bg-gray'
      base.remark = this.data.rejectReason
    }
    this.setData({ allTeachers, modalVisible: false }, () => {
      this.recalc()
      wx.showToast({ title: '已驳回（演示）', icon: 'none' })
    })
  },

  viewProfile() {
    wx.showToast({ title: '老师资料详情待接口接入', icon: 'none' })
  }

,
  onRemoteData() {
    this.onLoad()
  }
})
