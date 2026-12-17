const app = getApp()
const { ensureTeacherActive } = require('../../utils/guard')
const gradeHelper = require('../../utils/grade')
const config = require('../../config/index')
const api = require('../../utils/api')
const { nextId } = require('../../utils/id')

function randomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i += 1) {
    code += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return code
}

Page({
  data: {
    name: '',
    intro: '',
    notice: '',
    inviteCode: '',
    gradeOptions: [],
    gradeNames: [],
    gradeIndex: 0,
    selectedGrade: 8,
    selectedGradeName: '',
    subjectIndex: 0,
    subjectNames: [],
    creating: false
  },

  onLoad() {
    if (!ensureTeacherActive()) return
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const allowedGrades = user.roleKey === 'admin'
      ? mock.grades.map(g => g.grade)
      : (user.grades || [7, 8, 9]).slice()
    const gradeOptions = mock.grades.filter(g => allowedGrades.indexOf(g.grade) > -1)
    const selectedGrade = gradeOptions.length ? gradeOptions[0].grade : 8
    const gradeItem = gradeHelper.getGradeItem(selectedGrade)
    this.setData({
      inviteCode: randomCode(),
      subjectNames: mock.subjects.map(s => s.name),
      gradeOptions,
      gradeNames: gradeOptions.map(g => g.name),
      gradeIndex: 0,
      selectedGrade,
      selectedGradeName: gradeItem ? gradeItem.name : ''
    })
  },

  onGradeChange(e) {
    const index = Number(e.detail.value)
    const item = this.data.gradeOptions[index]
    if (!item) return
    this.setData({ gradeIndex: index, selectedGrade: item.grade, selectedGradeName: item.name })
  },

  onName(e) {
    this.setData({ name: e.detail.value })
  },

  onIntro(e) {
    this.setData({ intro: e.detail.value })
  },

  onNotice(e) {
    this.setData({ notice: e.detail.value })
  },

  onSubjectChange(e) {
    this.setData({ subjectIndex: Number(e.detail.value) })
  },

  refreshCode() {
    this.setData({ inviteCode: randomCode() })
    wx.showToast({ title: '已刷新邀请码', icon: 'none' })
  },

  copyCode() {
    wx.setClipboardData({
      data: this.data.inviteCode,
      success: () => wx.showToast({ title: '邀请码已复制', icon: 'none' })
    })
  },

  create() {
    if (this.data.creating) return
    if (!this.data.name.trim()) {
      wx.showToast({ title: '请填写班级名称', icon: 'none' })
      return
    }
    this.setData({ creating: true })
    wx.showLoading({ title: '创建中...', mask: true })

    if (!config.USE_MOCK) {
      const subject = app.globalData.mock.subjects[this.data.subjectIndex] || app.globalData.mock.subjects[0]
      api.request('/classes', {
        method: 'POST',
        data: {
          name: this.data.name.trim(),
          grade: this.data.selectedGrade,
          subjectId: subject ? subject.id : null,
          intro: this.data.intro || '',
          notice: this.data.notice || ''
        }
      }).then(data => app.refreshRemote().then(() => data))
        .then(data => {
          wx.hideLoading()
          wx.showToast({ title: '创建成功', icon: 'success' })
          setTimeout(() => wx.redirectTo({ url: `/pages/class/detail?id=${data.id}` }), 700)
        })
        .catch(err => {
          wx.hideLoading()
          this.setData({ creating: false })
          wx.showToast({ title: (err && err.msg) || '创建失败', icon: 'none' })
        })
      return
    }

    setTimeout(() => {
      const mock = app.globalData.mock
      const user = app.globalData.userInfo
      const subject = mock.subjects[this.data.subjectIndex] || mock.subjects[0]
      const newClass = {
        id: nextId(),
        name: this.data.name.trim(),
        shortName: this.data.name.trim().charAt(0),
        teacherId: user.id,
        teacherName: user.nickname,
        teacherShort: user.shortName,
        subjectName: subject.name,
        grade: this.data.selectedGrade,
        gradeName: this.data.selectedGradeName,
        memberCount: 0,
        homeworkCount: 0,
        inviteCode: this.data.inviteCode,
        notice: this.data.notice || '欢迎加入班级，作业会在这里发布。',
        joined: false,
        status: 1,
        coverClass: `cover-${subject.code}`,
        icon: subject.icon,
        createdAt: '2026-12-12'
      }
      mock.classes.unshift(newClass)
      wx.hideLoading()
      wx.showToast({ title: '创建成功（演示）', icon: 'success' })
      setTimeout(() => {
        wx.redirectTo({ url: `/pages/class/detail?id=${newClass.id}` })
      }, 700)
    }, 700)
  }
})
