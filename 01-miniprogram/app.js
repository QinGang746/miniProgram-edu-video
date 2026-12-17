const mock = require('./mock/index')
const config = require('./config/index')
const remote = require('./utils/remote')

App({
  onLaunch() {
    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
      const capsule = wx.getMenuButtonBoundingClientRect()
      const statusBar = info.statusBarHeight || 20
      const customBar = capsule ? capsule.bottom + capsule.top - statusBar : statusBar + 44
      this.globalData.StatusBar = statusBar
      this.globalData.CustomBar = customBar
      this.globalData.Custom = capsule
    } catch (e) {
      // 兜底值已在 globalData 中
    }

    const role = wx.getStorageSync('mockRole') || 'student'
    if (config.USE_MOCK) {
      this.setRole(role, true)
      this.globalData.readyPromise = Promise.resolve(true)
      return
    }
    this.globalData.readyPromise = remote.login(this, role, true)
      .then(user => {
        if (user && user.profileCompleted) wx.setStorageSync('mockProfileDone', true)
        return true
      })
      .catch(err => {
        console.warn('[remote] 登录失败', err)
        this.setRole(role, true)
        wx.showToast({ title: '网络连接异常，请稍后重试', icon: 'none', duration: 3000 })
        return false
      })
  },

  whenReady() {
    return this.globalData.readyPromise || Promise.resolve(true)
  },

  // ---------- 学习/身份视角切换 ----------
  // 学生只有学习模式；老师可切「学习模式 / 老师模式」；管理员可切「学习模式 / 管理员模式」。
  // 切换只影响页面展示与菜单，真实权限仍由服务端根据账号 role 判定。
  getModeOptions() {
    const user = this.globalData.userInfo || {}
    if (user.roleKey === 'teacher') {
      return [
        { key: 'study', name: '学习模式', icon: 'cuIcon-read', desc: '像学生一样看课学习' },
        { key: 'work', name: '老师模式', icon: 'cuIcon-edit', desc: '上传视频、班级与作业' }
      ]
    }
    if (user.roleKey === 'admin') {
      return [
        { key: 'study', name: '学习模式', icon: 'cuIcon-read', desc: '像学生一样看课学习' },
        { key: 'teacher', name: '老师模式', icon: 'cuIcon-edit', desc: '上传视频、班级与作业' },
        { key: 'manage', name: '管理员模式', icon: 'cuIcon-settings', desc: '平台与老师审核' }
      ]
    }
    return [{ key: 'study', name: '学习模式', icon: 'cuIcon-read', desc: '看课学习' }]
  },

  getViewMode() {
    const user = this.globalData.userInfo || {}
    const options = this.getModeOptions()
    const saved = wx.getStorageSync('eduViewMode')
    if (options.some(item => item.key === saved)) return saved
    if (user.roleKey === 'teacher') return 'work'
    if (user.roleKey === 'admin') return 'manage'
    return 'study'
  },

  setViewMode(mode) {
    const options = this.getModeOptions()
    const item = options.find(o => o.key === mode)
    if (!item) return false
    wx.setStorageSync('eduViewMode', mode)
    return true
  },

  getViewRole() {
    const user = this.globalData.userInfo || {}
    if (user.roleKey !== 'teacher' && user.roleKey !== 'admin') return 'student'
    const mode = this.getViewMode()
    if (mode === 'study') return 'student'
    if (mode === 'teacher') return 'teacher'
    return user.roleKey
  },

  setRole(role, silent) {
    if (!config.USE_MOCK) {
      const target = mock.users[role] ? role : 'student'
      this.globalData.role = target
      return remote.login(this, target, silent).catch(err => {
        console.warn('[remote] 切换角色失败，保留本地数据', err)
        this.setRoleLocal(role, silent)
        wx.showToast({ title: '网络连接异常，请稍后重试', icon: 'none', duration: 3000 })
        return this.globalData.userInfo
      })
    }
    this.setRoleLocal(role, silent)
    return Promise.resolve(this.globalData.userInfo)
  },

  setRoleLocal(role, silent) {
    const next = mock.users[role] ? role : 'student'
    this.globalData.role = next
    this.globalData.userInfo = mock.users[next]
    wx.setStorageSync('mockRole', next)
    if (!silent) {
      wx.showToast({ title: `已切换为${mock.users[next].roleName}`, icon: 'none' })
    }
  },

  adoptRemote(data, role) {
    return remote.adopt(this, data, role)
  },

  refreshRemote() {
    if (config.USE_MOCK) return Promise.resolve(true)
    return remote.refresh(this)
  },

  onRemoteReady(fn) {
    if (typeof fn !== 'function') return
    if (this.globalData.remoteReady) {
      fn()
      return
    }
    this.globalData.remoteListeners = this.globalData.remoteListeners || []
    this.globalData.remoteListeners.push(fn)
  },

  notifyRemoteListeners() {
    const listeners = this.globalData.remoteListeners || []
    this.globalData.remoteListeners = []
    listeners.forEach(fn => {
      try { fn() } catch (err) { console.error('[remote listener]', err) }
    })
  },

  globalData: {
    StatusBar: 20,
    CustomBar: 64,
    Custom: null,
    role: 'student',
    userInfo: mock.users.student,
    mock,
    remoteUser: null,
    teacherGrades: [],
    remoteReady: false,
    remoteLoginPromise: null,
    readyPromise: null
  }
})
