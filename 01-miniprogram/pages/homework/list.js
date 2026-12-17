const app = getApp()

function decorate(item, role) {
  const next = Object.assign({}, item)
  if (role === 'teacher' || role === 'admin') {
    next.filterKey = item.pendingGrade > 0 ? 'pending' : 'graded'
    if (item.status === 2) {
      next.statusText = '已结束'
      next.statusClass = 'bg-gray'
      next.filterKey = 'graded'
    } else if (item.submittedCount === 0) {
      next.statusText = '已发布'
      next.statusClass = 'bg-blue'
      next.filterKey = 'published'
    } else if (item.pendingGrade > 0) {
      next.statusText = `待批改 ${item.pendingGrade}`
      next.statusClass = 'bg-orange'
    } else {
      next.statusText = '已批改'
      next.statusClass = 'bg-green'
    }
  } else {
    const map = {
      pending: { text: '待提交', cls: 'bg-blue' },
      submitted: { text: '已提交', cls: 'bg-orange' },
      graded: { text: '已批改', cls: 'bg-green' }
    }
    const conf = map[item.studentStatus] || map.pending
    next.filterKey = item.studentStatus || 'pending'
    next.statusText = conf.text
    next.statusClass = conf.cls
  }
  return next
}

Page({
  data: {
    role: 'student',
    isPending: false,
    filter: 'all',
    tabs: [],
    allList: [],
    list: [],
    summary: '',
    pendingCount: 0
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 })
    }
    this.refresh()
  },

  refresh() {
    const mock = app.globalData.mock
    const role = app.getViewRole ? app.getViewRole() : app.globalData.userInfo.roleKey
    const isPending = app.globalData.role === 'teacherPending'
    const studentClassIds = mock.classes
      .filter(c => c.joined && c.status === 1)
      .map(c => c.id)
    const teacherClassIds = mock.classes
      .filter(c => c.teacherId === app.globalData.userInfo.id && c.status === 1)
      .map(c => c.id)

    let source
    if (role === 'admin') {
      source = mock.homework.slice()
    } else if (role === 'teacher') {
      source = isPending ? [] : mock.homework.filter(h => teacherClassIds.indexOf(h.classId) > -1)
    } else {
      source = mock.homework.filter(h => studentClassIds.indexOf(h.classId) > -1)
    }

    source = source.map(h => decorate(h, role))

    const tabs = (role === 'teacher' || role === 'admin')
      ? [
          { key: 'all', name: '全部' },
          { key: 'published', name: '已发布' },
          { key: 'pending', name: '待批改' },
          { key: 'graded', name: '已批改' }
        ]
      : [
          { key: 'all', name: '全部' },
          { key: 'pending', name: '待提交' },
          { key: 'submitted', name: '已提交' },
          { key: 'graded', name: '已批改' }
        ]

    const pendingCount = (role === 'teacher' || role === 'admin')
      ? source.reduce((sum, h) => sum + (h.status === 1 ? h.pendingGrade : 0), 0)
      : source.filter(h => h.filterKey === 'pending').length

    this.setData({
      role,
      isPending,
      tabs,
      allList: source,
      pendingCount,
      summary: isPending
        ? '老师资料审核中，通过后即可布置作业'
        : (role === 'teacher' || role === 'admin')
          ? `还有 ${pendingCount} 份作业待批改`
          : `还有 ${pendingCount} 份作业待提交`
    }, () => this.applyFilter())
  },

  selectFilter(e) {
    this.setData({ filter: e.currentTarget.dataset.key }, () => this.applyFilter())
  },

  applyFilter() {
    const { allList, filter } = this.data
    const list = filter === 'all' ? allList : allList.filter(h => h.filterKey === filter)
    this.setData({ list })
  },

  goHomework(e) {
    wx.navigateTo({ url: `/pages/homework/detail?id=${e.currentTarget.dataset.id}` })
  },

  goHomeworkEdit() {
    wx.navigateTo({ url: '/pages/teacher/homework-edit' })
  },

  goClass() {
    wx.switchTab({ url: '/pages/class/list' })
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
