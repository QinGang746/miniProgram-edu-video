const app = getApp()
const gradeHelper = require('../../utils/grade')
const config = require('../../config/index')
const api = require('../../utils/api')
const profileHelper = require('../../utils/profile')

Page({
  data: {
    role: 'student',
    isFirst: false,
    nickname: '',
    avatarUrl: '',
    avatarColor: '#0081ff',
    avatarShort: '学',
    realName: '',
    subjects: [],
    subjectNames: [],
    subjectIndex: 0,
    grades: [],
    gradeNames: [],
    gradeIndex: 0,
    studentGrade: 8,
    teacherGrades: [],
    gradeOptions: [],
    inviteCode: '',
    submitted: false,
    auditStatus: 0,
    auditRemark: ''
  },

  onLoad(options) {
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const grades = mock.grades
    const defaultGrade = Number(user.grade) || 8
    const teacherGrades = (user.grades || [7, 8, 9]).slice()
    const fallback = profileHelper.defaultProfile(user.id || Date.now())
    const nickname = user.nickname || fallback.nickname
    this.setData({
      isFirst: options.first === '1',
      subjects: mock.subjects,
      subjectNames: mock.subjects.map(s => s.name),
      nickname,
      avatarColor: fallback.avatarColor,
      avatarShort: profileHelper.shortNameOf(nickname),
      grades,
      gradeNames: grades.map(g => g.name),
      gradeIndex: gradeHelper.getGradeIndex(defaultGrade),
      studentGrade: defaultGrade,
      teacherGrades,
      gradeOptions: grades.map(g => Object.assign({}, g, {
        selected: teacherGrades.indexOf(g.grade) > -1
      }))
    })
  },

  selectRole(e) {
    this.setData({ role: e.currentTarget.dataset.role })
  },

  onChooseAvatar(e) {
    this.setData({ avatarUrl: e.detail.avatarUrl })
  },

  onNickname(e) {
    const nickname = e.detail.value
    this.setData({
      nickname,
      avatarShort: profileHelper.shortNameOf(nickname || this.data.nickname)
    })
  },

  onRealName(e) {
    this.setData({ realName: e.detail.value })
  },

  onSubjectChange(e) {
    this.setData({ subjectIndex: Number(e.detail.value) })
  },

  onGradeChange(e) {
    const index = Number(e.detail.value)
    const grade = this.data.grades[index]
    if (!grade) return
    this.setData({ gradeIndex: index, studentGrade: grade.grade })
  },

  toggleTeacherGrade(e) {
    const grade = Number(e.currentTarget.dataset.grade)
    const list = this.data.teacherGrades.slice()
    const index = list.indexOf(grade)
    if (index > -1) {
      if (list.length === 1) {
        wx.showToast({ title: '至少保留一个任教年级', icon: 'none' })
        return
      }
      list.splice(index, 1)
    } else {
      list.push(grade)
    }
    list.sort((a, b) => a - b)
    this.setData({
      teacherGrades: list,
      gradeOptions: this.data.gradeOptions.map(item => Object.assign({}, item, {
        selected: list.indexOf(item.grade) > -1
      }))
    })
  },

  onInviteCode(e) {
    this.setData({ inviteCode: e.detail.value })
  },

  submit() {
    if (!config.USE_MOCK) {
      this.submitRemote()
      return
    }
    const { role, realName, inviteCode } = this.data
    // 未授权/未填写昵称时自动使用默认随机昵称
    const nickname = (this.data.nickname || '').trim() || profileHelper.randomNickname(this.data.nickname || Date.now())
    if (!this.data.nickname) this.setData({ nickname })
    const avatarUrl = this.data.avatarUrl || ''

    if (role === 'student') {
      wx.showLoading({ title: '保存中...', mask: true })
      setTimeout(() => {
        wx.hideLoading()
        const gradeItem = this.data.grades[this.data.gradeIndex]
        const user = app.globalData.mock.users.student
        user.nickname = nickname.trim()
        if (avatarUrl) user.avatar = avatarUrl
        user.shortName = nickname.trim().charAt(0) || '学'
        if (gradeItem) {
          user.grade = gradeItem.grade
          user.gradeName = gradeItem.name
          user.bio = `${gradeItem.name} · 学生`
          wx.setStorageSync('selectedGrade', gradeItem.grade)
        }
        app.setRole('student', true)
        wx.setStorageSync('mockProfileDone', true)
        wx.setStorageSync('launchShown', true)
        wx.showToast({ title: '学生注册成功（演示）', icon: 'success' })
        setTimeout(() => wx.switchTab({ url: '/pages/index/index' }), 800)
      }, 600)
      return
    }

    if (!realName.trim()) {
      wx.showToast({ title: '请填写真实姓名', icon: 'none' })
      return
    }
    if (!this.data.teacherGrades.length) {
      wx.showToast({ title: '请选择任教年级', icon: 'none' })
      return
    }
    if (!inviteCode.trim()) {
      wx.showToast({ title: '请填写教师邀请码', icon: 'none' })
      return
    }
    if (inviteCode.trim() !== 'EDU2026') {
      wx.showToast({ title: '教师邀请码错误', icon: 'none' })
      return
    }

    wx.showLoading({ title: '提交审核...', mask: true })
    setTimeout(() => {
      wx.hideLoading()
      const pending = app.globalData.mock.users.teacherPending
      const subject = this.data.subjects[this.data.subjectIndex]
      pending.nickname = nickname.trim()
      pending.realName = realName.trim()
      pending.shortName = nickname.trim().charAt(0) || '师'
      pending.subjectName = subject ? subject.name : '语文'
      pending.subjectId = subject ? subject.id : 1
      pending.grades = this.data.teacherGrades.slice()
      pending.gradeNames = this.data.teacherGrades.map(g => gradeHelper.getGradeName(g)).join('、')
      pending.bio = `${pending.subjectName} · ${pending.gradeNames} · 等待审核`
      pending.auditStatus = 1
      if (this.data.avatarUrl) pending.avatar = this.data.avatarUrl
      app.setRole('teacherPending', true)
      wx.setStorageSync('mockProfileDone', true)
      wx.setStorageSync('launchShown', true)
      this.setData({ submitted: true, auditStatus: 1 })
      wx.showToast({ title: '已提交，等待审核', icon: 'none' })
    }, 700)
  },

  submitRemote() {
    const { role, realName, inviteCode, avatarUrl } = this.data
    // 未授权/未填写昵称时自动使用默认随机昵称
    let nickname = (this.data.nickname || '').trim()
    if (!nickname) {
      nickname = profileHelper.randomNickname(Date.now())
      this.setData({ nickname, avatarShort: profileHelper.shortNameOf(nickname) })
    }
    const payload = { role: role === 'student' ? 1 : 2, nickname, avatar: avatarUrl || '' }
    if (role === 'student') {
      const gradeItem = this.data.grades[this.data.gradeIndex]
      payload.grade = gradeItem ? gradeItem.grade : this.data.studentGrade
    } else {
      const subject = this.data.subjects[this.data.subjectIndex]
      if (!realName.trim()) { wx.showToast({ title: '请填写真实姓名', icon: 'none' }); return }
      if (!this.data.teacherGrades.length) { wx.showToast({ title: '请选择任教年级', icon: 'none' }); return }
      if (!inviteCode.trim()) { wx.showToast({ title: '请填写教师邀请码', icon: 'none' }); return }
      payload.realName = realName.trim()
      payload.subjectId = subject ? subject.id : 1
      payload.grades = this.data.teacherGrades
      payload.inviteCode = inviteCode.trim()
    }
    wx.showLoading({ title: role === 'student' ? '保存中...' : '提交审核...', mask: true })
    api.completeProfile(payload)
      .then(data => {
        const nextRole = role === 'student' ? 'student' : (Number(data.user.auditStatus) === 2 ? 'teacher' : 'teacherPending')
        return app.adoptRemote(data, nextRole)
      })
      .then(user => {
        wx.hideLoading()
        wx.setStorageSync('mockProfileDone', true)
        wx.setStorageSync('launchShown', true)
        if (role === 'student') {
          wx.showToast({ title: '学生注册成功', icon: 'success' })
          setTimeout(() => wx.switchTab({ url: '/pages/index/index' }), 700)
        } else if (Number(user.auditStatus) === 2) {
          wx.showToast({ title: '注册成功', icon: 'success' })
          setTimeout(() => wx.switchTab({ url: '/pages/index/index' }), 700)
        } else {
          this.setData({ submitted: true, auditStatus: 1 })
          wx.showToast({ title: '已提交，等待管理员审核', icon: 'none' })
        }
      })
      .catch(err => {
        wx.hideLoading()
        wx.showToast({ title: (err && err.msg) || '提交失败', icon: 'none' })
      })
  },

  goAdminReview() {
    app.setRole('admin')
    wx.navigateTo({ url: '/pages/admin/review' })
  },

  goHome() {
    wx.setStorageSync('mockProfileDone', true)
    wx.setStorageSync('launchShown', true)
    wx.switchTab({ url: '/pages/index/index' })
  },

  editAgain() {
    this.setData({ submitted: false, auditStatus: 0 })
  }
})
