const app = getApp()
const access = require('../../utils/access')
const feature = require('../../utils/feature')

Page({
  data: {
    course: {},
    videos: [],
    relatedCourses: [],
    role: 'student',
    canManage: false,
    showPayment: false
  },

  onLoad(options) {
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const viewRole = app.getViewRole ? app.getViewRole() : user.roleKey
    const id = Number(options.id)
    const course = mock.courses.find(c => c.id === id) || mock.courses[0]
    const showPayment = feature.isPaymentEnabled()
    const videos = mock.videos
      .filter(v => v.courseId === course.id && v.status === 1)
      .filter(v => showPayment || [0, 1].includes(Number(v.accessType)))
      .map(v => access.decorateVideo(v, user))
    const relatedCourses = mock.courses
      .filter(c => c.id !== course.id && c.subjectId === course.subjectId && Number(c.grade) === Number(course.grade))
      .slice(0, 2)
    this.setData({
      course,
      videos,
      relatedCourses,
      role: viewRole,
      canManage: viewRole === 'teacher' && Number(course.teacherId) === Number(user.id) && (user.roleKey === 'admin' || user.auditStatus === 2),
      showPayment
    })
  },

  goVideo(e) {
    wx.navigateTo({ url: `/pages/video/play?id=${e.currentTarget.dataset.id}` })
  },

  goCourse(e) {
    wx.redirectTo({ url: `/pages/course/detail?id=${e.currentTarget.dataset.id}` })
  },

  goUpload() {
    wx.navigateTo({ url: `/pages/teacher/upload?courseId=${this.data.course.id}` })
  },

  goVideos() {
    wx.navigateTo({ url: '/pages/teacher/videos' })
  },

  followTeacher() {
    wx.showToast({ title: '关注功能将在接口阶段接入', icon: 'none' })
  }

,
  onRemoteData() {
    if (this.data.course && this.data.course.id) this.onLoad({ id: this.data.course.id })
  }
})
