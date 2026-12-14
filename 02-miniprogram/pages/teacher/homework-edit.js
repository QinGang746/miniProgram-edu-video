const app = getApp()
const { ensureTeacherActive } = require('../../utils/guard')
const config = require('../../config/index')
const api = require('../../utils/api')
const { nextId } = require('../../utils/id')

Page({
  data: {
    classes: [],
    classTitles: [],
    classIndex: 0,
    title: '',
    content: '',
    deadlineDate: '2026-12-20',
    deadlineTime: '23:59',
    images: [],
    submitting: false,
    editing: false,
    editingId: null
  },

  onLoad(options) {
    if (!ensureTeacherActive()) return
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const classes = mock.classes.filter(c => c.teacherId === user.id && c.status === 1)
    const classTitles = classes.map(c => c.name)
    let classIndex = 0
    if (options.classId) {
      const idx = classes.findIndex(c => c.id === Number(options.classId))
      if (idx > -1) classIndex = idx
    }

    if (options.id) {
      const hw = mock.homework.find(h => h.id === Number(options.id))
      if (hw) {
        const idx = classes.findIndex(c => c.id === hw.classId)
        if (idx > -1) classIndex = idx
        this.setData({
          classes,
          classTitles,
          classIndex,
          title: hw.title,
          content: hw.content,
          deadlineDate: (hw.deadline || '2026-12-20 23:59').slice(0, 10),
          deadlineTime: (hw.deadline || '2026-12-20 23:59').slice(11, 16),
          editing: true,
          editingId: hw.id
        })
        return
      }
    }

    this.setData({ classes, classTitles, classIndex })
  },

  onClassChange(e) {
    this.setData({ classIndex: Number(e.detail.value) })
  },

  onTitleInput(e) {
    this.setData({ title: e.detail.value })
  },

  onContentInput(e) {
    this.setData({ content: e.detail.value })
  },

  onDateChange(e) {
    this.setData({ deadlineDate: e.detail.value })
  },

  onTimeChange(e) {
    this.setData({ deadlineTime: e.detail.value })
  },

  chooseImage() {
    const remain = 9 - this.data.images.length
    if (remain <= 0) {
      wx.showToast({ title: '最多 9 张图片', icon: 'none' })
      return
    }
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sizeType: ['compressed'],
      success: (res) => {
        const paths = res.tempFiles.map(f => f.tempFilePath)
        this.setData({ images: this.data.images.concat(paths) })
      }
    })
  },

  removeImage(e) {
    const index = Number(e.currentTarget.dataset.index)
    const images = this.data.images.slice()
    images.splice(index, 1)
    this.setData({ images })
  },

  publish() {
    if (this.data.submitting) return
    if (!this.data.classes[this.data.classIndex]) {
      wx.showToast({ title: '请先创建班级', icon: 'none' })
      return
    }
    if (!this.data.title.trim()) {
      wx.showToast({ title: '请填写作业标题', icon: 'none' })
      return
    }
    if (!this.data.content.trim()) {
      wx.showToast({ title: '请填写作业要求', icon: 'none' })
      return
    }
    this.setData({ submitting: true })
    wx.showLoading({ title: this.data.editing ? '保存中...' : '发布中...', mask: true })

    if (!config.USE_MOCK) {
      const classInfo = this.data.classes[this.data.classIndex]
      const payload = {
        classId: classInfo.id,
        subjectId: classInfo.subjectId,
        title: this.data.title.trim(),
        content: this.data.content.trim(),
        deadline: `${this.data.deadlineDate} ${this.data.deadlineTime}:00`,
        status: 1
      }
      const request = this.data.editing && this.data.editingId
        ? api.request(`/homework/${this.data.editingId}`, { method: 'PUT', data: payload })
        : api.request('/homework', { method: 'POST', data: payload })
      request.then(() => app.refreshRemote())
        .then(() => {
          wx.hideLoading()
          wx.showToast({ title: this.data.editing ? '已保存' : '发布成功', icon: 'success' })
          setTimeout(() => wx.navigateBack(), 700)
        })
        .catch(err => {
          wx.hideLoading()
          this.setData({ submitting: false })
          wx.showToast({ title: (err && err.msg) || '操作失败', icon: 'none' })
        })
      return
    }

    setTimeout(() => {
      wx.hideLoading()
      const mock = app.globalData.mock
      const classInfo = this.data.classes[this.data.classIndex]
      const deadline = `${this.data.deadlineDate} ${this.data.deadlineTime}`
      const payload = {
        classId: classInfo.id,
        className: classInfo.name,
        subjectName: classInfo.subjectName,
        teacherName: app.globalData.userInfo.nickname,
        title: this.data.title.trim(),
        content: this.data.content.trim(),
        deadline,
        deadlineText: `${this.data.deadlineDate.slice(5)} ${this.data.deadlineTime} 截止`,
        attachments: this.data.images.length
      }

      if (this.data.editing && this.data.editingId) {
        const target = mock.homework.find(h => h.id === this.data.editingId)
        if (target) Object.assign(target, payload)
      } else {
        mock.homework.unshift(Object.assign({
          id: nextId(),
          status: 1,
          teacherStatus: 'published',
          studentStatus: 'pending',
          statusText: '已发布',
          statusClass: 'bg-blue',
          submittedCount: 0,
          totalCount: classInfo.memberCount,
          pendingGrade: 0,
          myContent: '',
          myImages: [],
          score: null,
          comment: '',
          createdAt: '2026-12-12'
        }, payload))
      }

      wx.showToast({ title: this.data.editing ? '已保存（演示）' : '发布成功（演示）', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 800)
    }, 700)
  }
})
