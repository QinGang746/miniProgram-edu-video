const app = getApp()
const { ensureTeacherActive } = require('../../utils/guard')
const config = require('../../config/index')
const api = require('../../utils/api')

Page({
  data: {
    filter: 'all',
    tabs: [
      { key: 'all', name: '全部' },
      { key: 'online', name: '已上架' },
      { key: 'draft', name: '草稿' },
      { key: 'offline', name: '已下架' }
    ],
    allList: [],
    list: [],
    stats: { total: 0, online: 0, draft: 0, views: 0 }
  },

  onShow() {
    if (!ensureTeacherActive()) return
    this.refresh()
  },

  refresh() {
    const user = app.globalData.userInfo
    const allList = app.globalData.mock.teacherVideos
      .filter(v => v.teacherId === user.id)
      .map(v => Object.assign({}, v))
    const stats = {
      total: allList.length,
      online: allList.filter(v => v.status === 1).length,
      draft: allList.filter(v => v.status === 0).length,
      views: allList.reduce((sum, v) => sum + v.views, 0)
    }
    this.setData({ allList, stats }, () => this.applyFilter())
  },

  selectFilter(e) {
    this.setData({ filter: e.currentTarget.dataset.key }, () => this.applyFilter())
  },

  applyFilter() {
    const { allList, filter } = this.data
    const map = { all: null, online: 1, draft: 0, offline: 2 }
    const status = map[filter]
    const list = status === null ? allList : allList.filter(v => v.status === status)
    this.setData({ list })
  },

  toggleStatus(e) {
    const id = Number(e.currentTarget.dataset.id)
    const item = this.data.allList.find(v => v.id === id)
    if (!item) return
    const nextStatus = item.status === 1 ? 2 : 1
    const nextText = nextStatus === 1 ? '已上架' : '已下架'
    wx.showModal({
      title: nextStatus === 1 ? '上架视频' : '下架视频',
      content: nextStatus === 1 ? '上架后所有用户都能看到这个视频，确定上架吗？' : '下架后用户将无法在课程中看到这个视频，确定下架吗？',
      success: (res) => {
        if (!res.confirm) return
        const allList = this.data.allList.map(v => v.id === id
          ? Object.assign({}, v, {
              status: nextStatus,
              statusText: nextText,
              statusClass: nextStatus === 1 ? 'bg-green' : 'bg-gray'
            })
          : v)
        const stats = {
          total: allList.length,
          online: allList.filter(v => v.status === 1).length,
          draft: allList.filter(v => v.status === 0).length,
          views: allList.reduce((sum, v) => sum + v.views, 0)
        }
        const base = app.globalData.mock.teacherVideos.find(v => v.id === id)
        if (base) {
          base.status = nextStatus
          base.statusText = nextText
          base.statusClass = nextStatus === 1 ? 'bg-green' : 'bg-gray'
        }
        this.setData({ allList, stats }, () => {
          this.applyFilter()
          wx.showToast({ title: nextText, icon: 'none' })
        })
      }
    })
  },

  editVideo() {
    wx.showToast({ title: '编辑页将在接口阶段接入', icon: 'none' })
  },

  goUpload() {
    wx.navigateTo({ url: '/pages/teacher/upload' })
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
