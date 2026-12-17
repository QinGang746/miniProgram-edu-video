const app = getApp()
const gradeHelper = require('../../utils/grade')
const config = require('../../config/index')
const api = require('../../utils/api')
const { nextId } = require('../../utils/id')

function percent(value, total) {
  if (!total) return 0
  return Math.max(0, Math.min(100, Math.round((value / total) * 100)))
}

Page({
  data: {
    plan: null,
    editing: false,
    subjects: [],
    subjectNames: [],
    subjectIndex: 0,
    targetScore: '90',
    targetDate: '2027-01-15',
    dailyMinutes: 60,
    weeklyVideos: 5,
    dailyOptions: [30, 45, 60, 90, 120],
    dailyLabels: ['30 分钟', '45 分钟', '60 分钟', '90 分钟', '120 分钟'],
    dailyIndex: 2,
    weeklyOptions: [3, 5, 7, 10],
    weeklyLabels: ['3 节', '5 节', '7 节', '10 节'],
    weeklyIndex: 1,
    progress: { score: 0, minutes: 0, videos: 0 }
  },

  onShow() {
    this.loadPlan()
  },

  loadPlan() {
    const plan = app.globalData.mock.studyPlan
    if (!plan) {
      const user = app.globalData.userInfo
      const storedGrade = Number(wx.getStorageSync('selectedGrade'))
      const studyGrade = Number(user.grade) || storedGrade || 8
      const subjects = gradeHelper.getSubjectsForGrade(studyGrade)
      this.setData({
        plan: null,
        editing: true,
        subjects,
        subjectNames: subjects.map(s => s.name),
        subjectIndex: 0
      })
      return
    }
    const subjects = gradeHelper.getSubjectsForGrade(plan.grade)
    const subjectIndex = Math.max(0, subjects.findIndex(s => s.id === plan.subjectId))
    const dailyIndex = Math.max(0, this.data.dailyOptions.indexOf(plan.dailyMinutes))
    const weeklyIndex = Math.max(0, this.data.weeklyOptions.indexOf(plan.weeklyVideos))
    this.setData({
      plan,
      subjects,
      subjectNames: subjects.map(s => s.name),
      subjectIndex,
      targetScore: String(plan.targetScore),
      targetDate: plan.targetDate,
      dailyMinutes: plan.dailyMinutes,
      weeklyVideos: plan.weeklyVideos,
      dailyIndex,
      weeklyIndex,
      progress: {
        score: percent(plan.currentScore, plan.targetScore),
        minutes: percent(plan.weeklyMinutes, plan.dailyMinutes * 5),
        videos: percent(plan.weeklyVideosDone, plan.weeklyVideos)
      }
    })
  },

  toggleEdit() {
    this.setData({ editing: !this.data.editing })
  },

  onSubjectChange(e) {
    this.setData({ subjectIndex: Number(e.detail.value) })
  },

  onTargetScore(e) {
    this.setData({ targetScore: e.detail.value })
  },

  onDateChange(e) {
    this.setData({ targetDate: e.detail.value })
  },

  onDailyChange(e) {
    const index = Number(e.detail.value)
    this.setData({ dailyIndex: index, dailyMinutes: this.data.dailyOptions[index] })
  },

  onWeeklyChange(e) {
    const index = Number(e.detail.value)
    this.setData({ weeklyIndex: index, weeklyVideos: this.data.weeklyOptions[index] })
  },

  save() {
    const score = Number(this.data.targetScore)
    if (Number.isNaN(score) || score <= 0 || score > 150) {
      wx.showToast({ title: '目标分数请填 1~150', icon: 'none' })
      return
    }
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const subject = this.data.subjects[this.data.subjectIndex]
    if (!subject) {
      wx.showToast({ title: '请选择学科', icon: 'none' })
      return
    }
    if (!config.USE_MOCK) {
      const storedGrade = Number(wx.getStorageSync('selectedGrade'))
      const payload = {
        subjectId: subject.id,
        targetScore: score,
        targetDate: this.data.targetDate,
        dailyMinutes: this.data.dailyMinutes,
        weeklyVideos: this.data.weeklyVideos,
        grade: Number(user.grade) || storedGrade || 8
      }
      wx.showLoading({ title: '保存中...', mask: true })
      const request = mock.studyPlan && mock.studyPlan.id
        ? api.request(`/study-plan/${mock.studyPlan.id}`, { method: 'PUT', data: payload })
        : api.request('/study-plan', { method: 'POST', data: payload })
      request.then(() => app.refreshRemote())
        .then(() => {
          wx.hideLoading()
          this.setData({ editing: false })
          this.loadPlan()
          wx.showToast({ title: '计划已保存', icon: 'success' })
        })
        .catch(err => {
          wx.hideLoading()
          wx.showToast({ title: (err && err.msg) || '保存失败', icon: 'none' })
        })
      return
    }
    let plan = mock.studyPlan
    if (!plan) {
      const storedGrade = Number(wx.getStorageSync('selectedGrade'))
      const studyGrade = Number(user.grade) || storedGrade || 8
      const studyGradeItem = gradeHelper.getGradeItem(studyGrade)
      plan = {
        id: nextId(),
        userId: user.id,
        grade: studyGrade,
        gradeName: studyGradeItem ? studyGradeItem.name : '',
        status: 1,
        currentScore: 0,
        weeklyMinutes: 0,
        weeklyVideosDone: 0
      }
      mock.studyPlan = plan
    }
    plan.subjectId = subject.id
    plan.subjectName = subject.name
    plan.targetScore = score
    plan.targetDate = this.data.targetDate
    plan.dailyMinutes = this.data.dailyMinutes
    plan.weeklyVideos = this.data.weeklyVideos
    plan.updatedAt = '2026-12-12'
    this.setData({ editing: false })
    this.loadPlan()
    wx.showToast({ title: '计划已保存（演示）', icon: 'success' })
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
