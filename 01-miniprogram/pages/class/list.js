const app = getApp()

Page({
  data: {
    role: 'student',
    isPending: false,
    canJoin: false,
    canCreate: false,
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
    const role = app.getViewRole ? app.getViewRole() : user.roleKey
    const isPending = app.globalData.role === 'teacherPending'
    // 只有真实学生可以加入班级；老师/管理员在学习模式下不展示加入入口
    const canJoin = user.roleKey === 'student'
    const canCreate = role === 'teacher' && !isPending
    let classes = []
    if (role === 'teacher') {
      classes = isPending ? [] : mock.classes.filter(c => c.teacherId === user.id && c.status === 1)
    } else if (role === 'admin') {
      classes = mock.classes.filter(c => c.status === 1)
    } else if (canJoin) {
      classes = mock.classes.filter(c => c.joined && c.status === 1)
    } else {
      // 老师/管理员学习模式：展示自己创建的班级（只读）
      classes = mock.classes.filter(c => c.teacherId === user.id && c.status === 1)
    }
    const totalMembers = classes.reduce((sum, c) => sum + c.memberCount, 0)
    const totalHomework = classes.reduce((sum, c) => sum + c.homeworkCount, 0)
    this.setData({ role, isPending, canJoin, canCreate, classes, totalMembers, totalHomework })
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
