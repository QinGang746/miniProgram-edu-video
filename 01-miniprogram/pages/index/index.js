const app = getApp()
const gradeHelper = require('../../utils/grade')
const access = require('../../utils/access')
const time = require('../../utils/time')
const feature = require('../../utils/feature')
const statsHelper = require('../../utils/stats')

function percent(value, total) {
  if (!total) return 0
  return Math.max(0, Math.min(100, Math.round((value / total) * 100)))
}

Page({
  data: {
    role: 'student',
    roleKey: 'student',
    viewMode: 'study',
    viewModeName: '学习模式',
    user: {},
    greeting: '你好',
    grades: [],
    gradeNames: [],
    gradeIndex: 0,
    selectedGrade: 8,
    selectedGradeName: '',
    isAdvance: false,
    isReview: false,
    subjectsForGrade: [],
    banners: [],
    latestVideos: [],
    continueVideo: null,
    plan: null,
    planProgress: null,
    vipStatus: {},
    isVip: false,
    showPayment: false,
    timeText: '00:00:00',
    teacherStats: {},
    adminStats: {},
    teacherClasses: [],
    teacherVideos: [],
    pendingCount: 0,
    pendingTeacherList: [],
    teacherHomework: [],
    isPendingTeacher: false
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 })
    }
    this.refresh()
  },

  refresh() {
    const mock = app.globalData.mock
    const rawUser = app.globalData.userInfo
    // viewRole 决定页面呈现：老师/管理员切到学习模式后按学生视角展示首页与学习入口
    const viewRole = app.getViewRole ? app.getViewRole() : rawUser.roleKey
    const viewMode = app.getViewMode ? app.getViewMode() : 'study'
    const modeOptions = app.getModeOptions ? app.getModeOptions() : []
    const modeItem = modeOptions.find(o => o.key === viewMode) || modeOptions[0]
    const isStudyView = viewRole === 'student'
    const fallbackStudentStats = {
      studyHours: 0,
      finishedVideos: (mock.learningHistory || []).filter(h => h.finished).length,
      classCount: 0
    }
    const user = isStudyView && rawUser.roleKey !== 'student'
      ? Object.assign({}, rawUser, { stats: rawUser.studentStats || fallbackStudentStats })
      : rawUser
    const role = viewRole
    const roleKey = rawUser.roleKey
    const isPendingTeacher = app.globalData.role === 'teacherPending'
    const hour = new Date().getHours()
    const greeting = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好'

    const savedGrade = Number(wx.getStorageSync('selectedGrade'))
    const selectedGrade = savedGrade || Number(rawUser.grade) || 8
    const gradeItem = gradeHelper.getGradeItem(selectedGrade) || mock.grades[7]
    const gradeNames = gradeHelper.getGradeNames()
    const subjectsForGrade = gradeHelper.getSubjectsForGrade(selectedGrade)
    const showPayment = feature.isPaymentEnabled()

    const gradeVideos = mock.videos
      .filter(v => v.status === 1 && Number(v.grade) === Number(selectedGrade))
      .filter(v => showPayment || [0, 1].includes(Number(v.accessType)))
      .map(v => access.decorateVideo(v, user))

    let continueVideo = gradeVideos.find(v => v.progress > 0 && v.progress < 100)
    if (!continueVideo) {
      const any = mock.videos
        .filter(v => showPayment || [0, 1].includes(Number(v.accessType)))
        .find(v => v.progress > 0 && v.progress < 100)
      continueVideo = any ? access.decorateVideo(any, user) : null
    }

    const plan = isStudyView ? mock.studyPlan : null
    const planProgress = plan ? {
      score: percent(plan.currentScore, plan.targetScore),
      minutes: percent(plan.weeklyMinutes, plan.dailyMinutes * 5),
      videos: percent(plan.weeklyVideosDone, plan.weeklyVideos)
    } : null

    const vipStatus = access.getVipStatus(user)
    const teacherClassIds = mock.classes
      .filter(c => c.teacherId === rawUser.id)
      .map(c => c.id)

    const data = {
      role,
      roleKey,
      viewMode,
      viewModeName: (modeItem && modeItem.name) || (isStudyView ? '学习模式' : ''),
      user,
      greeting,
      grades: mock.grades,
      gradeNames,
      gradeIndex: gradeHelper.getGradeIndex(selectedGrade),
      selectedGrade,
      selectedGradeName: gradeItem ? gradeItem.name : '',
      isAdvance: roleKey === 'student' && !!rawUser.grade && gradeHelper.isAdvanceGrade(selectedGrade, rawUser.grade),
      isReview: roleKey === 'student' && !!rawUser.grade && gradeHelper.isReviewGrade(selectedGrade, rawUser.grade),
      subjectsForGrade,
      banners: mock.banners,
      latestVideos: gradeVideos.slice(0, 4),
      continueVideo,
      plan,
      planProgress,
      vipStatus,
      isVip: vipStatus.active,
      showPayment,
      timeText: time.formatHHMMSS(time.getBalanceSeconds()),
      teacherStats: isPendingTeacher ? user.stats : statsHelper.getTeacherStats(mock, rawUser),
      adminStats: mock.stats.admin,
      isPendingTeacher,
      teacherClasses: isPendingTeacher ? [] : mock.classes.filter(c => c.teacherId === rawUser.id).slice(0, 2),
      teacherVideos: isPendingTeacher ? [] : mock.teacherVideos.filter(v => v.teacherId === rawUser.id && v.status === 1).slice(0, 3),
      pendingCount: mock.pendingTeachers.filter(t => t.status === 1).length,
      pendingTeacherList: mock.pendingTeachers.filter(t => t.status === 1),
      teacherHomework: isPendingTeacher ? [] : mock.homework
        .filter(h => teacherClassIds.indexOf(h.classId) > -1 && h.teacherStatus === 'published' && h.pendingGrade > 0)
        .slice(0, 2)
        .map(h => Object.assign({}, h, {
          statusText: `待批改 ${h.pendingGrade}`,
          statusClass: 'bg-orange'
        }))
    }
    this.setData(data)
  },

  onGradeChange(e) {
    const index = Number(e.detail.value)
    const gradeItem = this.data.grades[index]
    if (!gradeItem) return
    wx.setStorageSync('selectedGrade', gradeItem.grade)
    this.refresh()
  },

  goVideo(e) {
    wx.navigateTo({ url: `/pages/video/play?id=${e.currentTarget.dataset.id}` })
  },

  goClass(e) {
    wx.navigateTo({ url: `/pages/class/detail?id=${e.currentTarget.dataset.id}` })
  },

  goHomework(e) {
    wx.navigateTo({ url: `/pages/homework/detail?id=${e.currentTarget.dataset.id}` })
  },

  goSubject(e) {
    wx.setStorageSync('courseFilterSubject', e.currentTarget.dataset.id)
    wx.setStorageSync('courseFilterGrade', this.data.selectedGrade)
    wx.switchTab({ url: '/pages/course/list' })
  },

  goCourseTab() {
    wx.setStorageSync('courseFilterGrade', this.data.selectedGrade)
    wx.switchTab({ url: '/pages/course/list' })
  },

  goClassTab() {
    wx.switchTab({ url: '/pages/class/list' })
  },

  goHomeworkTab() {
    wx.switchTab({ url: '/pages/homework/list' })
  },

  goHistory() {
    wx.navigateTo({ url: '/pages/my/history' })
  },

  goPlan() {
    wx.navigateTo({ url: '/pages/plan/plan' })
  },

  goVip() {
    wx.navigateTo({ url: '/pages/vip/vip' })
  },

  goTime() {
    wx.navigateTo({ url: '/pages/time/time' })
  },

  goMy() {
    wx.switchTab({ url: '/pages/my/index' })
  },

  goUpload() {
    wx.navigateTo({ url: '/pages/teacher/upload' })
  },

  goClassCreate() {
    wx.navigateTo({ url: '/pages/class/create' })
  },

  goHomeworkEdit() {
    wx.navigateTo({ url: '/pages/teacher/homework-edit' })
  },

  goVideos() {
    wx.navigateTo({ url: '/pages/teacher/videos' })
  },

  goReview() {
    wx.navigateTo({ url: '/pages/admin/review' })
  },

  goSearch() {
    wx.showToast({ title: '搜索将在接口阶段接入', icon: 'none' })
  },

  goRegister() {
    wx.navigateTo({ url: '/pages/register/register' })
  },

  onShareAppMessage() {
    return {
      title: '微课学堂 · 名师课程随时学',
      path: '/pages/index/index'
    }
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
