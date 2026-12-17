const app = getApp()
const time = require('../../utils/time')
const feature = require('../../utils/feature')
const config = require('../../config/index')
const api = require('../../utils/api')

Page({
  data: {
    account: {},
    balanceText: '00:00:00',
    tasks: [],
    selectedIndex: 0,
    ledger: [],
    selectedTask: null,
    showDemo: !config.USE_MOCK,
    showPayment: false
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    const account = time.getAccount()
    const tasks = time.getTasks()
    const selectedIndex = Math.min(this.data.selectedIndex, Math.max(0, tasks.length - 1))
    this.setData({
      account,
      balanceText: time.formatHHMMSS(account ? account.balanceSeconds : 0),
      tasks,
      selectedIndex,
      selectedTask: tasks[selectedIndex] || null,
      showPayment: feature.isPaymentEnabled(),
      ledger: (app.globalData.mock.timeLedger || []).slice(0, 6).map(item => Object.assign({}, item, {
        amountText: item.seconds >= 60 ? `${Math.round(item.seconds / 60)} 分钟` : `${item.seconds} 秒`
      }))
    })
  },

  selectTask(e) {
    const index = Number(e.currentTarget.dataset.index)
    const task = this.data.tasks[index]
    this.setData({ selectedIndex: index, selectedTask: task })
  },

  onPrimary() {
    const task = this.data.selectedTask
    if (!task) return
    if (task.finished) {
      wx.showToast({ title: '今日已完成', icon: 'none' })
      return
    }
    if (task.type === 'ad') {
      this.watchAd(task)
      return
    }
    this.doTask(task)
  },

  watchAd(task) {
    if (task.finished) {
      wx.showToast({ title: '今日已完成', icon: 'none' })
      return
    }
    wx.showModal({
      title: '模拟激励视频',
      content: `观看一段广告可领取 ${Math.round(task.rewardSeconds / 60)} 分钟阅读时长，当前为演示环境。`,
      confirmText: '看广告',
      confirmColor: '#f37b1d',
      success: (res) => {
        if (!res.confirm) return
        if (!config.USE_MOCK) {
          this.claimRemote(task.id)
          return
        }
        const result = time.claimTask(task.id)
        if (!result.ok) {
          wx.showToast({ title: result.msg, icon: 'none' })
          return
        }
        this.refresh()
        wx.showToast({ title: '已领取时长', icon: 'success' })
      }
    })
  },

  doTask(e) {
    const task = e && e.currentTarget ? this.data.tasks[Number(e.currentTarget.dataset.index)] : e
    if (!task) return
    if (task.finished) {
      wx.showToast({ title: '今日已完成', icon: 'none' })
      return
    }
    wx.showModal({
      title: '模拟任务',
      content: `完成「${task.title}」可领取 ${Math.round(task.rewardSeconds / 60)} 分钟。当前为演示环境，点击确认直接完成。`,
      confirmText: '完成任务',
      confirmColor: '#f37b1d',
      success: (res) => {
        if (!res.confirm) return
        if (!config.USE_MOCK) {
          this.claimRemote(task.id)
          return
        }
        const result = time.claimTask(task.id)
        if (!result.ok) {
          wx.showToast({ title: result.msg, icon: 'none' })
          return
        }
        this.refresh()
        wx.showToast({ title: '任务完成，时长已到账', icon: 'success' })
      }
    })
  },

  claimRemote(taskId) {
    wx.showLoading({ title: '领取中...', mask: true })
    api.request(`/time/tasks/${taskId}/claim`, { method: 'POST' })
      .then(() => app.refreshRemote())
      .then(() => {
        wx.hideLoading()
        this.refresh()
        wx.showToast({ title: '时长已到账', icon: 'success' })
      })
      .catch(err => {
        wx.hideLoading()
        wx.showToast({ title: (err && err.msg) || '领取失败', icon: 'none' })
      })
  },

  setLowBalance() {
    const account = time.getAccount()
    account.balanceSeconds = 60
    account.updatedAt = '2026-12-12 20:30:00'
    this.refresh()
    wx.showToast({ title: '已设为 1 分钟（演示）', icon: 'none' })
  },

  goVip() {
    wx.navigateTo({ url: '/pages/vip/vip' })
  }
,
  onRemoteData() {
    if (typeof this.onShow === 'function') this.onShow()
  }
})
