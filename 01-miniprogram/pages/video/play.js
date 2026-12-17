const app = getApp()
const access = require('../../utils/access')
const time = require('../../utils/time')
const feature = require('../../utils/feature')
const config = require('../../config/index')
const api = require('../../utils/api')

function formatTime(total) {
  const m = Math.floor(total / 60)
  const s = Math.floor(total % 60)
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`
}

Page({
  data: {
    video: {},
    related: [],
    role: 'student',
    playing: false,
    current: 0,
    currentText: '00:00',
    progress: 0,
    locked: false,
    isOwner: false,
    viewRole: 'student',
    showManage: false,
    unlockReason: '',
    unlockCta: '',
    unlockPrice: '',
    accessText: '',
    accessClass: '',
    timeRequired: false,
    timeBalance: 0,
    timeText: '00:00:00',
    timeExhausted: false,
    showPayment: false
  },

  onLoad(options) {
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const id = Number(options.id)
    const base = mock.videos.find(v => v.id === id) || mock.videos[0]
    const video = access.decorateVideo(base, user)
    const progress = video.progress || 0
    const current = Math.floor(video.duration * progress / 100)
    const showPayment = feature.isPaymentEnabled()
    const related = mock.videos
      .filter(v => v.id !== video.id && (v.courseId === video.courseId || v.subjectCode === video.subjectCode))
      .filter(v => showPayment || [0, 1].includes(Number(v.accessType)))
      .slice(0, 3)
      .map(v => access.decorateVideo(v, user))
    this.setData({
      video,
      related,
      role: user.roleKey,
      viewRole: app.getViewRole ? app.getViewRole() : user.roleKey,
      current,
      currentText: formatTime(current),
      progress,
      showPayment
    }, () => this.refreshAccess())
  },

  onShow() {
    // 从 VIP 页/购买流程返回后重新判断权益
    if (this.data.video && this.data.video.id) this.refreshAccess()
  },

  refreshAccess() {
    const user = app.globalData.userInfo
    const info = access.getVideoAccess(this.data.video, user)
    const timeRequired = !info.owner && !!info.timeRequired
    const balance = time.getBalanceSeconds()
    const paymentHidden = !this.data.showPayment && [2, 3].includes(Number(this.data.video.accessType)) && !info.owner
    this.setData({
      locked: paymentHidden ? true : info.locked,
      isOwner: !!info.owner,
      // 仅老师模式展示视频管理入口；学习模式/管理员模式不展示
      showManage: !!info.owner && this.data.viewRole === 'teacher',
      unlockReason: paymentHidden ? '该内容暂未开放' : (info.reason || ''),
      unlockCta: paymentHidden ? '' : (info.cta || ''),
      unlockPrice: paymentHidden ? '' : (info.product ? access.formatPrice(info.product.price) : ''),
      accessText: info.accessText || this.data.video.accessText,
      accessClass: info.accessClass || this.data.video.accessClass,
      timeRequired: paymentHidden ? false : timeRequired,
      timeBalance: balance,
      timeText: time.formatHHMMSS(balance)
    })
    if ((info.locked || paymentHidden) && this.data.playing) {
      this.stopTimer()
      this.setData({ playing: false })
    }
  },

  onUnload() {
    this.stopTimer()
  },

  onHide() {
    this.stopTimer()
    this.setData({ playing: false })
  },

  togglePlay() {
    if (this.data.locked) {
      wx.showToast({ title: '请先解锁视频', icon: 'none' })
      return
    }
    if (this.data.playing) {
      this.stopTimer()
      this.setData({ playing: false })
      return
    }
    if (this.data.timeRequired) {
      const pre = time.getPrecheck(this.data.video, app.globalData.userInfo)
      if (pre.blocked) {
        wx.showModal({
          title: '阅读时长不足',
          content: this.data.showPayment
            ? '观看 VIP 视频需要阅读时长，开通 VIP 可免时长。'
            : '观看 VIP 视频需要阅读时长，请先去领取。',
          confirmText: '去领取',
          success: (res) => { if (res.confirm) this.goTime() }
        })
        return
      }
      if (pre.warn) {
        wx.showModal({
          title: '阅读时长可能不够',
          content: pre.message + '，是否继续观看？',
          confirmText: '继续观看',
          cancelText: '去领时长',
          success: (res) => {
            if (res.confirm) this.beginPlayback()
            else this.goTime()
          }
        })
        return
      }
    }
    this.beginPlayback()
  },

  beginPlayback() {
    if (config.USE_MOCK) {
      this.setData({ playing: true })
      this.startTimer()
      return
    }
    wx.showLoading({ title: '开始播放...', mask: true })
    api.request('/time/session/start', { method: 'POST', data: { videoId: this.data.video.id } })
      .then(data => {
        wx.hideLoading()
        this.remoteSession = data.sessionId
        this.setData({
          playing: true,
          timeBalance: data.balance,
          timeText: time.formatHHMMSS(data.balance),
          timeRequired: !!data.timeRequired && !data.exempt
        })
        this.startTimer()
      })
      .catch(err => {
        wx.hideLoading()
        wx.showToast({ title: (err && err.msg) || '无法开始播放', icon: 'none' })
      })
  },

  sendHeartbeat(seconds) {
    if (!this.remoteSession) return
    api.request('/time/session/heartbeat', { method: 'POST', data: { sessionId: this.remoteSession, deltaSeconds: seconds } })
      .then(data => {
        this.setData({ timeBalance: data.balance, timeText: time.formatHHMMSS(data.balance) })
        if (data.exhausted) {
          this.stopTimer()
          this.setData({ playing: false, timeBalance: 0, timeText: time.formatHHMMSS(0) })
          this.showTimeExhausted()
        }
      })
      .catch(() => {})
  },

  startTimer() {
    if (this.timer) { clearInterval(this.timer); this.timer = null }
    this.sessionConsumed = 0
    this.remoteTick = 0
    this.timer = setInterval(() => {
      const { video, current } = this.data
      if (!config.USE_MOCK) {
        this.remoteTick = (this.remoteTick || 0) + 1
        if (this.remoteTick % 5 === 0) this.sendHeartbeat(5)
      } else if (this.data.timeRequired) {
        const balance = time.consumeTick()
        if (balance <= 0) {
          this.stopTimer()
          this.setData({ playing: false, timeBalance: 0, timeText: time.formatHHMMSS(0) })
          this.showTimeExhausted()
          return
        }
        this.sessionConsumed = (this.sessionConsumed || 0) + 1
        this.setData({ timeBalance: balance, timeText: time.formatHHMMSS(balance) })
      }
      const duration = video.duration || 1
      let next = current + 1
      if (next >= duration) {
        next = duration
        this.stopTimer()
        this.setData({ playing: false })
      }
      this.setData({
        current: next,
        currentText: formatTime(next),
        progress: Math.min(100, Math.floor(next / duration * 100))
      })
      if (next >= duration) this.saveProgress()
    }, 1000)
  },

  stopTimer() {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    this.saveProgress()
    if (!config.USE_MOCK) {
      if (this.remoteSession) {
        api.request('/time/session/end', { method: 'POST', data: { sessionId: this.remoteSession } }).catch(() => {})
        this.remoteSession = null
      }
      return
    }
    if (this.data.timeRequired && this.sessionConsumed > 0) {
      time.logConsume(this.sessionConsumed, '观看 VIP 视频')
      this.sessionConsumed = 0
    }
  },

  saveProgress() {
    const video = this.data.video
    if (!video || !video.id || !video.duration) return
    const percent = this.data.current > 0
      ? Math.max(1, Math.min(100, Math.floor(this.data.current / video.duration * 100)))
      : 0
    if (percent <= 0) return
    if (!config.USE_MOCK) {
      api.request('/learning/record', {
        method: 'POST',
        data: { videoId: video.id, progress: this.data.current, duration: video.duration }
      }).catch(() => {})
    }
    const mock = app.globalData.mock
    const base = mock.videos.find(v => v.id === video.id)
    if (base) base.progress = percent
    const history = mock.learningHistory || []
    const existing = history.find(h => h.videoId === video.id)
    if (existing) {
      existing.progress = percent
      existing.updatedAt = '刚刚'
    } else {
      history.unshift({
        id: Date.now(),
        videoId: video.id,
        title: video.title,
        courseTitle: video.courseTitle || '',
        teacherName: video.teacherName || '',
        coverClass: video.coverClass || '',
        icon: video.icon || '',
        progress: percent,
        durationText: video.durationText || '--:--',
        updatedAt: '刚刚'
      })
    }
  },

  buyUnlock() {
    if (!this.data.locked) return
    if (this.data.video.accessType === 1) {
      this.goTime()
      return
    }
    const price = this.data.unlockPrice
    wx.showModal({
      title: '模拟支付',
      content: `确认支付 ¥${price} 解锁「${this.data.video.title}」吗？当前为演示环境，不会真实扣款。`,
      confirmText: '确认支付',
      confirmColor: '#f37b1d',
      success: (res) => {
        if (!res.confirm) return
        if (!config.USE_MOCK) {
          wx.showLoading({ title: '支付中...', mask: true })
          api.request(`/videos/${this.data.video.id}/unlock`, { method: 'POST' })
            .then(() => app.refreshRemote())
            .then(() => {
              wx.hideLoading()
              this.refreshAccess()
              wx.showToast({ title: '解锁成功', icon: 'success' })
            })
            .catch(err => {
              wx.hideLoading()
              wx.showToast({ title: (err && err.msg) || '解锁失败', icon: 'none' })
            })
          return
        }
        const result = access.unlockVideo(this.data.video)
        if (!result.ok) {
          wx.showToast({ title: result.msg, icon: 'none' })
          return
        }
        this.refreshAccess()
        wx.showToast({ title: '支付成功（演示）', icon: 'success' })
      }
    })
  },

  goVip() {
    wx.navigateTo({ url: '/pages/vip/vip' })
  },

  goTime() {
    wx.navigateTo({ url: '/pages/time/time' })
  },

  showTimeExhausted() {
    const adTask = (app.globalData.mock.timeTasks || []).find(t => t.id === 1) || { rewardSeconds: 600 }
    const adMinutes = Math.round(adTask.rewardSeconds / 60)
    wx.showModal({
      title: '阅读时长已用完',
      content: `观看一段广告可领取 ${adMinutes} 分钟，继续观看吗？`,
      confirmText: '看广告',
      cancelText: '去时长页',
      success: (res) => {
        if (!res.confirm) {
          this.goTime()
          return
        }
        if (!config.USE_MOCK) {
          api.request('/time/tasks/1/claim', { method: 'POST' })
            .then(() => app.refreshRemote())
            .then(() => {
              const balance = time.getBalanceSeconds()
              this.setData({ timeBalance: balance, timeText: time.formatHHMMSS(balance), timeExhausted: false })
              wx.showToast({ title: '已领取时长', icon: 'success' })
            })
            .catch(err => {
              wx.showModal({ title: '领取失败', content: (err && err.msg) || '今日次数可能已用完', showCancel: false })
            })
          return
        }
        const result = time.claimTask(1)
        if (!result.ok) {
          wx.showModal({
            title: '今日广告次数已用完',
            content: '去阅读时长页完成阅读/推荐视频任务，也可以明天再来。',
            showCancel: false,
            confirmText: '去时长页',
            success: () => this.goTime()
          })
          return
        }
        const balance = time.getBalanceSeconds()
        this.setData({
          timeBalance: balance,
          timeText: time.formatHHMMSS(balance),
          timeExhausted: false
        })
        wx.showToast({ title: `已领取 ${Math.round(result.rewardSeconds / 60)} 分钟`, icon: 'success' })
      }
    })
  },

  goVideo(e) {
    wx.redirectTo({ url: `/pages/video/play?id=${e.currentTarget.dataset.id}` })
  },

  goCourse() {
    wx.navigateTo({ url: `/pages/course/detail?id=${this.data.video.courseId}` })
  },

  goUpload() {
    wx.navigateTo({ url: `/pages/teacher/upload?courseId=${this.data.video.courseId}` })
  },

  onAction(e) {
    const type = e.currentTarget.dataset.type
    const map = {
      fav: '收藏功能将在接口阶段接入',
      share: '请点击右上角转发给好友',
      note: '笔记功能将在后续版本开放'
    }
    wx.showToast({ title: map[type] || '功能开发中', icon: 'none' })
  },

  onShareAppMessage() {
    return {
      title: this.data.video.title,
      path: `/pages/video/play?id=${this.data.video.id}`
    }
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
