const app = getApp()

Page({
  data: {
    role: 'student',
    isPending: false,
    classes: [],
    totalMembers: 0,
    totalHomework: 0
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 3 })
    }
    this.refresh()
  },

  refresh() {
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const role = user.roleKey
    const isPending = app.globalData.role === 'teacherPending'
    let classes = []
    if (role === 'teacher') {
      classes = isPending ? [] : mock.classes.filter(c => c.teacherId === user.id && c.status === 1)
    } else if (role === 'admin') {
      classes = mock.classes.filter(c => c.status === 1)
    } else {
      classes = mock.classes.filter(c => c.joined && c.status === 1)
    }
    const totalMembers = classes.reduce((sum, c) => sum + c.memberCount, 0)
    const totalHomework = classes.reduce((sum, c) => sum + c.homeworkCount, 0)
    this.setData({ role, isPending, classes, totalMembers, totalHomework })
  },

  goClass(e) {
    wx.navigateTo({ url: `/pages/class/detail?id=${e.currentTarget.dataset.id}` })
  },

  goJoin() {
    wx.navigateTo({ url: '/pages/class/join' })
  },

  goCreate() {
    wx.navigateTo({ url: '/pages/class/create' })
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
