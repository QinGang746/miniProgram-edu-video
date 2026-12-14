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
        console.warn('[remote] 登录失败，回退到本地演示数据', err)
        this.setRole(role, true)
        wx.showToast({ title: '后端未连接，已回退演示数据', icon: 'none', duration: 3000 })
        return false
      })
  },

  whenReady() {
    return this.globalData.readyPromise || Promise.resolve(true)
  },

  setRole(role, silent) {
    if (!config.USE_MOCK) {
      const target = mock.users[role] ? role : 'student'
      this.globalData.role = target
      return remote.login(this, target, silent).catch(err => {
        console.warn('[remote] 切换角色失败，保留本地数据', err)
        this.setRoleLocal(role, silent)
        wx.showToast({ title: '后端未连接，已使用演示数据', icon: 'none', duration: 3000 })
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
