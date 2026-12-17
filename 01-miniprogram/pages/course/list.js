const app = getApp()
const gradeHelper = require('../../utils/grade')
const feature = require('../../utils/feature')

Page({
  data: {
    role: 'student',
    grades: [],
    gradeNames: [],
    gradeIndex: 0,
    selectedGrade: 8,
    selectedGradeName: '',
    isAdvance: false,
    isReview: false,
    subjects: [],
    subjectTabs: [],
    courses: [],
    selectedSubject: 0,
    showPayment: false
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 })
    }
    const user = app.globalData.userInfo
    const savedGrade = Number(wx.getStorageSync('courseFilterGrade'))
    const selectedGrade = savedGrade || Number(user.grade) || 8
    const savedSubject = Number(wx.getStorageSync('courseFilterSubject'))
    if (savedSubject) wx.removeStorageSync('courseFilterSubject')
    this.setData({
      role: user.roleKey,
      selectedGrade,
      selectedSubject: savedSubject || 0
    })
    this.loadData()
  },

  loadData() {
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const selectedGrade = this.data.selectedGrade
    const gradeItem = gradeHelper.getGradeItem(selectedGrade)
    const subjects = gradeHelper.getSubjectsForGrade(selectedGrade)
    const selectedSubject = this.data.selectedSubject

    let courses = mock.courses.filter(c => Number(c.grade) === Number(selectedGrade) && c.status === 1)
    const showPayment = feature.isPaymentEnabled()
    if (!showPayment) {
      courses = courses.filter(c => mock.videos.some(v =>
        v.courseId === c.id && v.status === 1 && [0, 1].includes(Number(v.accessType))
      ))
    }
    if (selectedSubject) {
      courses = courses.filter(c => Number(c.subjectId) === Number(selectedSubject))
    }

    this.setData({
      grades: mock.grades,
      gradeNames: gradeHelper.getGradeNames(),
      gradeIndex: gradeHelper.getGradeIndex(selectedGrade),
      selectedGradeName: gradeItem ? gradeItem.name : '',
      isAdvance: user.roleKey === 'student' && gradeHelper.isAdvanceGrade(selectedGrade, user.grade),
      isReview: user.roleKey === 'student' && gradeHelper.isReviewGrade(selectedGrade, user.grade),
      subjects,
      subjectTabs: [{ id: 0, name: '全部', icon: 'cuIcon-apps', color: '#0081ff' }].concat(subjects),
      courses,
      showPayment
    })
  },

  onGradeChange(e) {
    const index = Number(e.detail.value)
    const gradeItem = this.data.grades[index]
    if (!gradeItem) return
    wx.setStorageSync('courseFilterGrade', gradeItem.grade)
    this.setData({ selectedGrade: gradeItem.grade, selectedSubject: 0 }, () => this.loadData())
  },

  selectSubject(e) {
    const id = Number(e.currentTarget.dataset.id)
    this.setData({ selectedSubject: id }, () => this.loadData())
  },

  goCourse(e) {
    wx.navigateTo({ url: `/pages/course/detail?id=${e.currentTarget.dataset.id}` })
  },

  goSearch() {
    wx.showToast({ title: '搜索将在接口阶段接入', icon: 'none' })
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
