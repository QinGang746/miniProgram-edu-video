const app = getApp()
const config = require('../../config/index')
const api = require('../../utils/api')

Page({
  data: {
    homework: {},
    content: '',
    images: [],
    submitting: false
  },

  onLoad(options) {
    if (app.globalData.userInfo.roleKey !== 'student') {
      wx.showModal({
        title: '无权限',
        content: '只有学生账号可以提交作业。',
        showCancel: false,
        success: () => wx.navigateBack()
      })
      return
    }
    const mock = app.globalData.mock
    const id = Number(options.id)
    const homework = mock.homework.find(h => h.id === id) || mock.homework[0]
    this.setData({
      homework,
      content: homework.myContent || ''
    })
  },

  onInput(e) {
    this.setData({ content: e.detail.value })
  },

  chooseImage() {
    const remain = 9 - this.data.images.length
    if (remain <= 0) {
      wx.showToast({ title: '最多上传 9 张图片', icon: 'none' })
      return
    }
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const paths = res.tempFiles.map(f => f.tempFilePath)
        this.setData({ images: this.data.images.concat(paths) })
      },
      fail: () => {
        wx.showToast({ title: '已取消选择', icon: 'none' })
      }
    })
  },

  removeImage(e) {
    const index = Number(e.currentTarget.dataset.index)
    const images = this.data.images.slice()
    images.splice(index, 1)
    this.setData({ images })
  },

  previewImage(e) {
    const index = Number(e.currentTarget.dataset.index)
    wx.previewImage({
      current: this.data.images[index],
      urls: this.data.images
    })
  },

  submit() {
    if (this.data.submitting) return
    const homework = this.data.homework
    if (homework.status === 2) {
      wx.showToast({ title: '作业已结束，不能再提交', icon: 'none' })
      return
    }
    if (homework.deadline) {
      const deadline = new Date(String(homework.deadline).replace(/-/g, '/'))
      if (!isNaN(deadline.getTime()) && Date.now() > deadline.getTime()) {
        wx.showToast({ title: '已过截止时间', icon: 'none' })
        return
      }
    }
    const content = (this.data.content || '').trim()
    if (!content && this.data.images.length === 0) {
      wx.showToast({ title: '请填写答案或上传图片', icon: 'none' })
      return
    }
    if (!config.USE_MOCK) {
      this.submitRemote(content)
      return
    }
    this.setData({ submitting: true })
    wx.showLoading({ title: '提交中...', mask: true })
    setTimeout(() => {
      wx.hideLoading()
      const text = content || '已提交图片作业，等待老师批改。'
      const mockHomework = app.globalData.mock.homework.find(h => h.id === this.data.homework.id)
      if (mockHomework) {
        mockHomework.studentStatus = 'submitted'
        mockHomework.statusText = '已提交'
        mockHomework.statusClass = 'bg-orange'
        mockHomework.myContent = text
        mockHomework.myImages = this.data.images.length ? [1] : []
      }
      wx.setStorageSync('submittedHomeworkId', this.data.homework.id)
      wx.setStorageSync('submittedContent', text)
      wx.showToast({ title: '提交成功', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 700)
    }, 700)
  },

  submitRemote(content) {
    this.setData({ submitting: true })
    wx.showLoading({ title: '提交中...', mask: true })
    const homeworkId = this.data.homework.id
    const paths = this.data.images.slice()
    const uploaded = []
    const next = index => {
      if (index >= paths.length) {
        return api.request(`/homework/${homeworkId}/submit`, {
          method: 'POST',
          data: { content, images: uploaded }
        })
      }
      return api.uploadFile('/upload/image', paths[index], 'file').then(data => {
        uploaded.push(data.relativeUrl)
        return next(index + 1)
      })
    }
    next(0)
      .then(() => app.refreshRemote())
      .then(() => {
        wx.hideLoading()
        wx.setStorageSync('submittedHomeworkId', homeworkId)
        wx.setStorageSync('submittedContent', content)
        wx.showToast({ title: '提交成功', icon: 'success' })
        setTimeout(() => wx.navigateBack(), 700)
      })
      .catch(err => {
        wx.hideLoading()
        this.setData({ submitting: false })
        wx.showToast({ title: (err && err.msg) || '提交失败', icon: 'none' })
      })
  }
})
