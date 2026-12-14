const app = getApp()
const { ensureTeacherActive } = require('../../utils/guard')
const feature = require('../../utils/feature')
const config = require('../../config/index')
const api = require('../../utils/api')

Page({
  data: {
    homework: {},
    homeworkId: null,
    allSubmissions: [],
    list: [],
    filter: 'pending',
    tabs: [
      { key: 'pending', name: '待批改' },
      { key: 'graded', name: '已批改' },
      { key: 'all', name: '全部' }
    ],
    stats: { submitted: 0, pending: 0, graded: 0 },
    modalVisible: false,
    gradeIndex: -1,
    gradeScore: '',
    gradeComment: '',
    aiGradingEnabled: false
  },

  onLoad(options) {
    if (!ensureTeacherActive()) return
    const mock = app.globalData.mock
    const aiGradingEnabled = feature.isFeatureEnabled('ai_grading', app.globalData.userInfo)
    const id = Number(options.homeworkId || this.data.homeworkId)
    const homework = mock.homework.find(h => h.id === id) || mock.homework[0]
    if (!homework) return
    const allSubmissions = (mock.submissions[homework.id] || []).map(s => Object.assign({}, s, {
      imageList: Array.from({ length: s.images || 0 }).map((_, i) => i)
    }))
    const submitted = homework.submittedCount || allSubmissions.length
    const pending = homework.pendingGrade || 0
    this.setData({
      homework,
      homeworkId: homework.id,
      allSubmissions,
      stats: {
        submitted,
        pending,
        graded: Math.max(0, submitted - pending)
      },
      aiGradingEnabled
    }, () => this.applyFilter())
  },

  applyFilter() {
    const { allSubmissions, filter } = this.data
    const list = filter === 'all'
      ? allSubmissions
      : allSubmissions.filter(s => (filter === 'pending' ? s.status === 0 : s.status === 1))
    this.setData({ list })
  },

  selectFilter(e) {
    this.setData({ filter: e.currentTarget.dataset.key }, () => this.applyFilter())
  },

  aiGrade(e) {
    const index = Number(e.currentTarget.dataset.index)
    const item = this.data.list[index]
    if (!item) return
    wx.showLoading({ title: 'AI 分析中...', mask: true })
    setTimeout(() => {
      wx.hideLoading()
      const score = 88
      const comment = 'AI 建议：思路基本正确，第 2 步公式代入需要补充；第 4 步结论可以再检查取值范围。建议得分 88 分。'
      wx.showModal({
        title: 'AI 批改建议',
        content: `建议分数：${score} 分
评语：${comment}`,
        confirmText: '采用建议',
        cancelText: '关闭',
        success: (res) => {
          if (!res.confirm) return
          this.setData({
            modalVisible: true,
            gradeIndex: index,
            gradeScore: String(score),
            gradeComment: comment
          })
        }
      })
    }, 1100)
  },

  openGrade(e) {
    const index = Number(e.currentTarget.dataset.index)
    const item = this.data.list[index]
    this.setData({
      modalVisible: true,
      gradeIndex: index,
      gradeScore: item.score === null || item.score === undefined ? '' : String(item.score),
      gradeComment: item.comment || ''
    })
  },

  closeGrade() {
    this.setData({ modalVisible: false })
  },

  onScoreInput(e) {
    this.setData({ gradeScore: e.detail.value })
  },

  onCommentInput(e) {
    this.setData({ gradeComment: e.detail.value })
  },

  submitGrade() {
    const score = Number(this.data.gradeScore)
    if (!this.data.gradeScore || Number.isNaN(score) || score < 0 || score > 100) {
      wx.showToast({ title: '请输入 0~100 的分数', icon: 'none' })
      return
    }
    const index = this.data.gradeIndex
    const target = this.data.list[index]
    if (!target) return
    if (!config.USE_MOCK) {
      wx.showLoading({ title: '保存中...', mask: true })
      api.request(`/homework/submissions/${target.id}/grade`, {
        method: 'POST',
        data: { score, comment: this.data.gradeComment || '已批改' }
      }).then(() => app.refreshRemote())
        .then(() => {
          wx.hideLoading()
          this.setData({ modalVisible: false })
          wx.showToast({ title: '批改已保存', icon: 'success' })
          this.onRemoteData()
        })
        .catch(err => {
          wx.hideLoading()
          wx.showToast({ title: (err && err.msg) || '保存失败', icon: 'none' })
        })
      return
    }
    const wasPending = target.status === 0

    const allSubmissions = this.data.allSubmissions.map(s => s.id === target.id
      ? Object.assign({}, s, {
          status: 1,
          score,
          comment: this.data.gradeComment || '已批改'
        })
      : s)

    const stats = Object.assign({}, this.data.stats)
    if (wasPending) {
      stats.pending = Math.max(0, stats.pending - 1)
      stats.graded += 1
    }

    const mock = app.globalData.mock
    const baseList = mock.submissions[this.data.homework.id]
    if (baseList) {
      const base = baseList.find(s => s.id === target.id)
      if (base) {
        base.status = 1
        base.score = score
        base.comment = this.data.gradeComment || '已批改'
      }
    }
    const mockHomework = mock.homework.find(h => h.id === this.data.homework.id)
    if (mockHomework && wasPending) {
      mockHomework.pendingGrade = Math.max(0, (mockHomework.pendingGrade || 0) - 1)
    }

    this.setData({ allSubmissions, stats, modalVisible: false }, () => {
      this.applyFilter()
      wx.showToast({ title: '批改已保存（演示）', icon: 'success' })
    })
  },

  previewImages() {
    wx.showToast({ title: '静态演示：图片占位', icon: 'none' })
  }

,
  onRemoteData() {
    const id = this.data.homeworkId || (this.data.homework && this.data.homework.id)
    if (id) this.onLoad({ homeworkId: id })
  }
})
