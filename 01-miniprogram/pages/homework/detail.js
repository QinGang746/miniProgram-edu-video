const app = getApp()

Page({
  data: {
    homework: {},
    role: 'student',
    canManage: false,
    canSubmit: false,
    displayStatus: '',
    displayStatusClass: 'bg-blue',
    attachmentList: [],
    mySubmission: null,
    submissions: [],
    submittedCount: 0,
    totalCount: 0,
    pendingGrade: 0
  },

  onLoad(options) {
    const mock = app.globalData.mock
    const id = Number(options.id)
    const homework = mock.homework.find(h => h.id === id) || mock.homework[0]
    const role = app.getViewRole ? app.getViewRole() : app.globalData.userInfo.roleKey
    const user = app.globalData.userInfo
    const homeworkClass = mock.classes.find(c => c.id === homework.classId)
    const canManage = role === 'teacher' && (user.roleKey === 'admin' || user.auditStatus === 2) && !!homeworkClass && homeworkClass.teacherId === user.id
    let displayStatus = homework.statusText
    let displayStatusClass = homework.statusClass
    if (canManage) {
      if (homework.status === 2) {
        displayStatus = '已结束'
        displayStatusClass = 'bg-gray'
      } else if (homework.submittedCount === 0) {
        displayStatus = '已发布'
        displayStatusClass = 'bg-blue'
      } else if (homework.pendingGrade > 0) {
        displayStatus = `待批改 ${homework.pendingGrade}`
        displayStatusClass = 'bg-orange'
      } else {
        displayStatus = '已批改'
        displayStatusClass = 'bg-green'
      }
    } else if (role === 'student') {
      const map = {
        pending: { text: '待提交', cls: 'bg-blue' },
        submitted: { text: '已提交', cls: 'bg-orange' },
        graded: { text: '已批改', cls: 'bg-green' }
      }
      const conf = map[homework.studentStatus] || { text: '已结束', cls: 'bg-gray' }
      displayStatus = conf.text
      displayStatusClass = conf.cls
    }
    const attachmentList = []
    for (let i = 0; i < (homework.attachments || 0); i += 1) attachmentList.push(i)
    const submissions = mock.submissions[homework.id] || []
    this.setData({
      homework,
      role,
      canManage,
      // 只有真实学生账号可以提交作业；老师/管理员学习模式仅查看，不展示提交入口
      canSubmit: role === 'student' && user.roleKey === 'student',
      displayStatus,
      displayStatusClass,
      attachmentList,
      submissions,
      submittedCount: homework.submittedCount || 0,
      totalCount: homework.totalCount || 0,
      pendingGrade: homework.pendingGrade || 0,
      mySubmission: {
        content: homework.myContent || '',
        images: homework.myImages || [],
        score: homework.score,
        comment: homework.comment || ''
      }
    })
  },

  onShow() {
    const submittedId = wx.getStorageSync('submittedHomeworkId')
    if (!submittedId || !this.data.homework.id) return
    if (Number(submittedId) === this.data.homework.id) {
      wx.removeStorageSync('submittedHomeworkId')
      this.setData({
        'homework.studentStatus': 'submitted',
        'homework.statusText': '已提交',
        'homework.statusClass': 'bg-orange',
        displayStatus: '已提交',
        displayStatusClass: 'bg-orange',
        'homework.myContent': wx.getStorageSync('submittedContent') || '已完成作业，等待老师批改。',
        'mySubmission.content': wx.getStorageSync('submittedContent') || '已完成作业，等待老师批改。',
        'mySubmission.images': [1],
        'mySubmission.score': null,
        'mySubmission.comment': ''
      })
    }
  },

  goSubmit() {
    wx.navigateTo({ url: `/pages/homework/submit?id=${this.data.homework.id}` })
  },

  goSubmissions() {
    wx.navigateTo({ url: `/pages/teacher/submissions?homeworkId=${this.data.homework.id}` })
  },

  goHomeworkEdit() {
    wx.navigateTo({ url: `/pages/teacher/homework-edit?id=${this.data.homework.id}` })
  },

  previewImage() {
    wx.showToast({ title: '静态演示：图片占位', icon: 'none' })
  }

,
  onRemoteData() {
    if (this.data.homework && this.data.homework.id) this.onLoad({ id: this.data.homework.id })
  }
})
