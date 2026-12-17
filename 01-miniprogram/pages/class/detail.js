const app = getApp()
const config = require('../../config/index')
const api = require('../../utils/api')

Page({
  data: {
    classInfo: {},
    role: 'student',
    canManage: false,
    tab: 'homework',
    homework: [],
    members: [],
    memberTotal: 0
  },

  onLoad(options) {
    const mock = app.globalData.mock
    const id = Number(options.id)
    const classInfo = mock.classes.find(c => c.id === id) || mock.classes[0]
    const role = app.getViewRole ? app.getViewRole() : app.globalData.userInfo.roleKey
    const user = app.globalData.userInfo
    const canManage = role === 'teacher' && (user.roleKey === 'admin' || user.auditStatus === 2) && classInfo.teacherId === user.id
    const homework = mock.homework.filter(h => h.classId === classInfo.id).map(h => {
      const item = Object.assign({}, h)
      if (canManage) {
        if (h.status === 2) {
          item.statusText = '已结束'
          item.statusClass = 'bg-gray'
        } else if (h.submittedCount === 0) {
          item.statusText = '已发布'
          item.statusClass = 'bg-blue'
        } else if (h.pendingGrade > 0) {
          item.statusText = `待批改 ${h.pendingGrade}`
          item.statusClass = 'bg-orange'
        } else {
          item.statusText = '已批改'
          item.statusClass = 'bg-green'
        }
      } else if (role === 'student') {
        const map = {
          pending: { text: '待提交', cls: 'bg-blue' },
          submitted: { text: '已提交', cls: 'bg-orange' },
          graded: { text: '已批改', cls: 'bg-green' }
        }
        const conf = map[h.studentStatus] || { text: '已结束', cls: 'bg-gray' }
        item.statusText = conf.text
        item.statusClass = conf.cls
      }
      return item
    })
    const savedMembers = mock.classMembers && mock.classMembers[classInfo.id]
    const members = savedMembers || (classInfo.memberCount > 0 ? mock.classmates.slice(0, Math.min(8, classInfo.memberCount)) : [])
    this.setData({
      classInfo,
      role,
      canManage,
      homework,
      members,
      memberTotal: classInfo.memberCount
    })
  },

  switchTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab })
  },

  copyCode() {
    wx.setClipboardData({
      data: this.data.classInfo.inviteCode,
      success: () => wx.showToast({ title: '邀请码已复制', icon: 'none' })
    })
  },

  goHomework(e) {
    wx.navigateTo({ url: `/pages/homework/detail?id=${e.currentTarget.dataset.id}` })
  },

  goHomeworkEdit() {
    wx.navigateTo({ url: `/pages/teacher/homework-edit?classId=${this.data.classInfo.id}` })
  },

  goSubmissions(e) {
    wx.navigateTo({
      url: `/pages/teacher/submissions?homeworkId=${e.currentTarget.dataset.id}`
    })
  },

  removeMember(e) {
    const id = Number(e.currentTarget.dataset.id)
    const member = this.data.members.find(m => m.id === id)
    wx.showModal({
      title: '移除成员',
      content: `确定将「${member ? member.name : '该同学'}」移出班级吗？移除后该生将不能再查看新作业。`,
      confirmColor: '#f37b1d',
      success: (res) => {
        if (!res.confirm) return
        if (!config.USE_MOCK) {
          api.request(`/classes/${this.data.classInfo.id}/members/${id}`, { method: 'DELETE' })
            .then(() => app.refreshRemote())
            .then(() => {
              wx.showToast({ title: '已移除', icon: 'none' })
              this.onRemoteData()
            })
            .catch(err => wx.showToast({ title: (err && err.msg) || '移除失败', icon: 'none' }))
          return
        }
        const members = this.data.members.filter(m => m.id !== id)
        const classInfo = Object.assign({}, this.data.classInfo, {
          memberCount: Math.max(0, Number(this.data.classInfo.memberCount || 0) - 1)
        })
        const base = app.globalData.mock.classes.find(c => c.id === classInfo.id)
        if (base) base.memberCount = classInfo.memberCount
        app.globalData.mock.classMembers = app.globalData.mock.classMembers || {}
        app.globalData.mock.classMembers[classInfo.id] = members
        this.setData({
          members,
          classInfo,
          memberTotal: classInfo.memberCount
        })
        wx.showToast({ title: '已移除（演示）', icon: 'none' })
      }
    })
  },

  archiveClass() {
    wx.showModal({
      title: '归档班级',
      content: '归档后班级不再接受新成员，现有作业与提交保留。确定归档吗？',
      confirmColor: '#f37b1d',
      success: (res) => {
        if (res.confirm) {
          if (!config.USE_MOCK) {
            api.request(`/classes/${this.data.classInfo.id}`, { method: 'DELETE' })
              .then(() => app.refreshRemote())
              .then(() => {
                wx.showToast({ title: '已归档', icon: 'none' })
                setTimeout(() => wx.navigateBack(), 600)
              })
              .catch(err => wx.showToast({ title: (err && err.msg) || '归档失败', icon: 'none' }))
            return
          }
          const classInfo = Object.assign({}, this.data.classInfo, { status: 0 })
          const base = app.globalData.mock.classes.find(c => c.id === classInfo.id)
          if (base) base.status = 0
          this.setData({ classInfo })
          wx.showToast({ title: '已归档（演示）', icon: 'none' })
        }
      }
    })
  }

,
  onRemoteData() {
    if (this.data.classInfo && this.data.classInfo.id) this.onLoad({ id: this.data.classInfo.id })
  }
})
