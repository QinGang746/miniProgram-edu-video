const app = getApp()
const config = require('../../config/index')
const gradeHelper = require('../../utils/grade')
const access = require('../../utils/access')
const time = require('../../utils/time')
const feature = require('../../utils/feature')
const statsHelper = require('../../utils/stats')
const api = require('../../utils/api')

Page({
  data: {
    roleKey: 'student',
    viewRole: 'student',
    viewMode: 'study',
    modeOptions: [],
    studyGradeName: '',
    roleOption: 'student',
    showRolePreview: config.DEV_ROLE_SWITCH,
    user: {},
    stats: {},
    gradeNames: [],
    gradeIndex: 0,
    vipStatus: {},
    isVip: false,
    showPayment: false,
    entitlementCount: 0,
    timeText: '00:00:00',
    roleOptions: [
      { key: 'student', name: '学生' },
      { key: 'teacher', name: '老师' },
      { key: 'teacherPending', name: '待审核' },
      { key: 'admin', name: '管理员' }
    ],
    menus: []
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 4 })
    }
    const user = app.globalData.userInfo
    const roleKey = user.roleKey
    const viewRole = app.getViewRole ? app.getViewRole() : roleKey
    const viewMode = app.getViewMode ? app.getViewMode() : 'study'
    const modeOptions = app.getModeOptions ? app.getModeOptions() : []
    const vipStatus = access.getVipStatus(user)
    const entitlementCount = (app.globalData.mock.entitlements || [])
      .filter(e => e.userId === user.id && e.status === 1 && (e.type === 2 || e.type === 3)).length
    const gradeNames = gradeHelper.getGradeNames()
    const savedGrade = Number(wx.getStorageSync('selectedGrade'))
    const studyGrade = roleKey === 'student' ? Number(user.grade) : (savedGrade || 8)
    const studyGradeItem = gradeHelper.getGradeItem(studyGrade)
    const stats = viewRole === 'teacher' && (roleKey === 'admin' || user.auditStatus === 2)
      ? statsHelper.getTeacherStats(app.globalData.mock, user)
      : (viewRole === 'student' ? (user.studentStats || user.stats || {}) : (user.stats || {}))
    this.setData({
      user,
      roleKey,
      viewRole,
      viewMode,
      modeOptions,
      studyGradeName: studyGradeItem ? studyGradeItem.name : (user.gradeName || ''),
      roleOption: app.globalData.role,
      showRolePreview: config.DEV_ROLE_SWITCH,
      stats,
      gradeNames,
      gradeIndex: gradeHelper.getGradeIndex(studyGrade),
      vipStatus,
      isVip: vipStatus.active,
      showPayment: feature.isPaymentEnabled(),
      entitlementCount,
      timeText: time.formatHHMMSS(time.getBalanceSeconds())
    }, () => this.buildMenus(viewRole))
  },

  buildMenus(viewRole) {
    const realRole = this.data.roleKey
    const accountMenus = [
      { key: 'loginCode', icon: 'cuIcon-key', color: 'linear-gradient(135deg,#0081ff,#1cbbb4)', title: '登录验证码', desc: '查看后台登录 6 位验证码（10 分钟刷新）' },
      { key: 'account', icon: 'cuIcon-profile', color: 'linear-gradient(135deg,#9aa8b8,#5b6779)', title: '账号资料', desc: '查看登录账号、绑定手机号' }
    ]
    const learningMenus = [
      { key: 'plan', icon: 'cuIcon-calendar', color: 'linear-gradient(135deg,#4facfe,#0081ff)', title: '学习计划', desc: '目标分数、每日时长与每周视频' },
      { key: 'time', icon: 'cuIcon-time', color: 'linear-gradient(135deg,#f6d365,#f39c12)', title: '阅读时长', desc: `剩余 ${this.data.timeText} · 看广告领时长` },
      ...(this.data.showPayment && realRole !== 'admin' ? [
        { key: 'vip', icon: 'cuIcon-vip', color: 'linear-gradient(135deg,#f6d365,#f39c12)', title: this.data.isVip ? '我的 VIP' : '开通 VIP', desc: this.data.isVip ? `有效期至 ${this.data.vipStatus.expireText}` : 'VIP 视频免阅读时长' },
        { key: 'purchases', icon: 'cuIcon-order', color: 'linear-gradient(135deg,#a18cd1,#6739b6)', title: '我的已购', desc: `系列课与单视频 · ${this.data.entitlementCount} 项` }
      ] : []),
      { key: 'history', icon: 'cuIcon-time', color: 'linear-gradient(135deg,#9aa8b8,#5b6779)', title: '学习记录', desc: '继续上次未看完的视频' },
      ...accountMenus
    ]

    // 老师/管理员切换到学习模式：按学生视角展示学习类菜单，真实身份权限仍保留在老师/管理员模式中
    if (realRole !== 'student' && viewRole === 'student') {
      this.setData({ menus: learningMenus })
      return
    }

    if (viewRole === 'admin') {
      this.setData({
        menus: [
          { key: 'review', icon: 'cuIcon-profile', color: 'linear-gradient(135deg,#fbc97a,#f37b1d)', title: '老师审核', desc: '通过或驳回老师入驻申请' },
          { key: 'class', icon: 'cuIcon-friend', color: 'linear-gradient(135deg,#43e7d5,#1cbbb4)', title: '全部班级', desc: '查看平台班级与成员' },
          { key: 'search', icon: 'cuIcon-people', color: 'linear-gradient(135deg,#4facfe,#0081ff)', title: '用户管理', desc: '禁用/启用用户（预留）' },
          ...accountMenus
        ]
      })
      return
    }

    if (viewRole === 'teacher') {
      this.setData({
        menus: [
          { key: 'upload', icon: 'cuIcon-upload', color: 'linear-gradient(135deg,#4facfe,#0081ff)', title: '上传视频', desc: '小程序分片或电脑上传' },
          { key: 'videos', icon: 'cuIcon-video', color: 'linear-gradient(135deg,#a18cd1,#6739b6)', title: '我的视频', desc: '管理、上架、下架' },
          { key: 'time', icon: 'cuIcon-time', color: 'linear-gradient(135deg,#f6d365,#f39c12)', title: '阅读时长', desc: `剩余 ${this.data.timeText} · 看广告领时长` },
          { key: 'homeworkEdit', icon: 'cuIcon-form', color: 'linear-gradient(135deg,#fbc97a,#f37b1d)', title: '布置作业', desc: '给班级发布新作业' },
          { key: 'class', icon: 'cuIcon-friend', color: 'linear-gradient(135deg,#43e7d5,#1cbbb4)', title: '我的班级', desc: '邀请码、成员与作业' },
          { key: 'history', icon: 'cuIcon-time', color: 'linear-gradient(135deg,#9aa8b8,#5b6779)', title: '学习记录', desc: '你最近观看的视频' },
          ...accountMenus
        ]
      })
      return
    }

    this.setData({
      menus: [
        { key: 'plan', icon: 'cuIcon-calendar', color: 'linear-gradient(135deg,#4facfe,#0081ff)', title: '学习计划', desc: '目标分数、每日时长与每周视频' },
        { key: 'time', icon: 'cuIcon-time', color: 'linear-gradient(135deg,#f6d365,#f39c12)', title: '阅读时长', desc: `剩余 ${this.data.timeText} · 看广告领时长` },
        ...(this.data.showPayment ? [
          { key: 'vip', icon: 'cuIcon-vip', color: 'linear-gradient(135deg,#f6d365,#f39c12)', title: this.data.isVip ? '我的 VIP' : '开通 VIP', desc: this.data.isVip ? `有效期至 ${this.data.vipStatus.expireText}` : 'VIP 视频免阅读时长' },
          { key: 'purchases', icon: 'cuIcon-order', color: 'linear-gradient(135deg,#a18cd1,#6739b6)', title: '我的已购', desc: `系列课与单视频 · ${this.data.entitlementCount} 项` }
        ] : []),
        { key: 'class', icon: 'cuIcon-friend', color: 'linear-gradient(135deg,#43e7d5,#1cbbb4)', title: '我的班级', desc: '已加入的班级与作业' },
        { key: 'history', icon: 'cuIcon-time', color: 'linear-gradient(135deg,#9aa8b8,#5b6779)', title: '学习记录', desc: '继续上次未看完的视频' },
        { key: 'homework', icon: 'cuIcon-form', color: 'linear-gradient(135deg,#fbc97a,#f37b1d)', title: '我的作业', desc: '待提交、已提交、已批改' },
        ...accountMenus
      ]
    })
  },

  onModeChange(e) {
    const mode = e.currentTarget.dataset.mode
    if (!mode || mode === this.data.viewMode) return
    if (!app.setViewMode(mode)) return
    const item = this.data.modeOptions.find(o => o.key === mode)
    wx.showToast({ title: `已切换为${(item && item.name) || '新模式'}`, icon: 'none' })
    this.onShow()
  },

  switchRole(e) {
    // 正式环境关闭开发预览，角色只由服务端返回，客户端不能自选
    if (!this.data.showRolePreview) return
    const role = e.currentTarget.dataset.role
    if (role === this.data.roleOption) return
    app.setRole(role).then(() => {
      wx.reLaunch({ url: '/pages/index/index' })
    }).catch(err => {
      wx.showToast({ title: (err && err.msg) || '切换失败', icon: 'none' })
    })
  },

  onMenuTap(e) {
    const key = e.currentTarget.dataset.key
    const map = {
      review: '/pages/admin/review',
      class: '/pages/class/list',
      upload: '/pages/teacher/upload',
      videos: '/pages/teacher/videos',
      homeworkEdit: '/pages/teacher/homework-edit',
      history: '/pages/my/history',
      loginCode: '/pages/my/login-code',
      account: '/pages/my/account',
      homework: '/pages/homework/list',
      plan: '/pages/plan/plan',
      time: '/pages/time/time',
      vip: '/pages/vip/vip',
      purchases: '/pages/my/purchases'
    }
    if (key === 'class' || key === 'homework') {
      wx.switchTab({ url: map[key] })
      return
    }
    if (key === 'search') {
      wx.showToast({ title: '功能将在接口阶段接入', icon: 'none' })
      return
    }
    wx.navigateTo({ url: map[key] })
  },

  onGradeChange(e) {
    if (this.data.viewRole !== 'student') return
    const index = Number(e.detail.value)
    const item = app.globalData.mock.grades[index]
    if (!item) return
    if (this.data.roleKey !== 'student') {
      // 老师/管理员在学习模式下只切换本地学习年级，不改账号资料
      wx.setStorageSync('selectedGrade', item.grade)
      this.onShow()
      wx.showToast({ title: `学习年级切换为${item.name}`, icon: 'none' })
      return
    }
    if (!config.USE_MOCK) {
      wx.showLoading({ title: '保存中...', mask: true })
      api.request('/user/grade', { method: 'PUT', data: { grade: item.grade } })
        .then(() => app.refreshRemote())
        .then(() => {
          wx.hideLoading()
          wx.setStorageSync('selectedGrade', item.grade)
          wx.showToast({ title: `已切换为${item.name}`, icon: 'none' })
          this.onShow()
        })
        .catch(err => {
          wx.hideLoading()
          wx.showToast({ title: (err && err.msg) || '保存失败', icon: 'none' })
        })
      return
    }
    const user = app.globalData.userInfo
    user.grade = item.grade
    user.gradeName = item.name
    user.bio = `${item.name} · 学生`
    if (app.globalData.mock.studyPlan) {
      app.globalData.mock.studyPlan.grade = item.grade
      app.globalData.mock.studyPlan.gradeName = item.name
    }
    wx.setStorageSync('selectedGrade', item.grade)
    this.setData({ user, gradeIndex: index })
    wx.showToast({ title: `已切换为${item.name}`, icon: 'none' })
  },

  goRegister() {
    wx.navigateTo({ url: '/pages/register/register' })
  },

  goAbout() {
    wx.navigateTo({ url: '/pages/my/about' })
  },

  goAudit() {
    if (this.data.roleKey === 'admin') {
      wx.navigateTo({ url: '/pages/admin/review' })
      return
    }
    wx.showToast({ title: '演示：注册页可查看审核状态', icon: 'none' })
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
