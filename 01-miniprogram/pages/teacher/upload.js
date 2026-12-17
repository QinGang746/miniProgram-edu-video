const app = getApp()
const config = require('../../config/index')
const gradeHelper = require('../../utils/grade')
const api = require('../../utils/api')
const { nextId } = require('../../utils/id')
const { ensureTeacherActive } = require('../../utils/guard')

function formatSize(bytes) {
  if (!bytes) return '0 MB'
  const mb = bytes / 1024 / 1024
  return `${mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)} MB`
}

function randomCode() {
  return String(Math.floor(100000 + Math.random() * 900000))
}

Page({
  data: {
    role: 'teacher',
    canUpload: true,
    auditStatus: 2,
    gradeOptions: [],
    gradeNames: [],
    gradeIndex: 0,
    selectedGrade: 8,
    selectedGradeName: '',
    accessOptions: [
      { value: 0, label: '免费' },
      { value: 1, label: 'VIP 可看' },
      { value: 2, label: '系列课程' },
      { value: 3, label: '单个视频' }
    ],
    accessIndex: 0,
    price: '',
    courseTitles: [],
    courses: [],
    courseIndex: 0,
    showCourseForm: false,
    newCourseTitle: '',
    subjectOptions: [],
    subjectNames: [],
    subjectIndex: 0,
    title: '',
    description: '',
    coverUrl: '',
    fileName: '',
    fileSize: 0,
    fileSizeText: '',
    uploading: false,
    uploaded: false,
    uploadProgress: 0,
    pcCode: '',
    pcUrl: config.WEB_UPLOAD_URL
  },

  onLoad(options) {
    if (!ensureTeacherActive()) return
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const role = user.roleKey
    const allowedGrades = role === 'admin'
      ? mock.grades.map(g => g.grade)
      : (user.grades || [7, 8, 9]).slice()
    const gradeOptions = mock.grades.filter(g => allowedGrades.indexOf(g.grade) > -1)

    const teacherCourses = mock.courses.filter(c => c.teacherId === user.id)
    let selectedGrade = teacherCourses.length ? Number(teacherCourses[0].grade) : (gradeOptions.length ? gradeOptions[0].grade : 8)
    let presetCourse = null
    if (options.courseId) {
      presetCourse = mock.courses.find(c => c.id === Number(options.courseId))
      if (presetCourse && allowedGrades.indexOf(Number(presetCourse.grade)) > -1) {
        selectedGrade = Number(presetCourse.grade)
      }
    }

    const gradeItem = gradeHelper.getGradeItem(selectedGrade)
    const gradeSubjects = gradeHelper.getSubjectsForGrade(selectedGrade) || []
    const courses = mock.courses.filter(c => c.teacherId === user.id && Number(c.grade) === Number(selectedGrade))
    const courseTitles = courses.map(c => `${c.subjectName} · ${c.title}`)
    let courseIndex = 0
    if (presetCourse) {
      const idx = courses.findIndex(c => c.id === presetCourse.id)
      if (idx > -1) courseIndex = idx
    }

    this.setData({
      role,
      // 管理员不需要老师审核状态；仅老师账号需要 auditStatus=2
      canUpload: role === 'admin' || (role === 'teacher' && user.auditStatus === 2),
      auditStatus: user.auditStatus,
      gradeOptions,
      gradeNames: gradeOptions.map(g => g.name),
      gradeIndex: Math.max(0, gradeOptions.findIndex(g => g.grade === selectedGrade)),
      selectedGrade,
      selectedGradeName: gradeItem ? gradeItem.name : '',
      subjectOptions: gradeSubjects,
      subjectNames: gradeSubjects.map(s => s.name),
      subjectIndex: 0,
      courses,
      courseTitles,
      courseIndex,
      pcCode: '843921'
    })
    if (!config.USE_MOCK) this.refreshPcCode(true)
  },

  loadCourses(grade) {
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const courses = mock.courses.filter(c => c.teacherId === user.id && Number(c.grade) === Number(grade))
    const gradeItem = gradeHelper.getGradeItem(grade)
    const gradeSubjects = gradeHelper.getSubjectsForGrade(grade) || []
    this.setData({
      selectedGrade: grade,
      selectedGradeName: gradeItem ? gradeItem.name : '',
      gradeIndex: Math.max(0, this.data.gradeOptions.findIndex(g => g.grade === grade)),
      subjectOptions: gradeSubjects,
      subjectNames: gradeSubjects.map(s => s.name),
      subjectIndex: 0,
      courses,
      courseTitles: courses.map(c => `${c.subjectName} · ${c.title}`),
      courseIndex: 0
    })
  },

  toggleCourseForm() {
    this.setData({ showCourseForm: !this.data.showCourseForm, newCourseTitle: '' })
  },

  onNewCourseTitle(e) {
    this.setData({ newCourseTitle: e.detail.value })
  },

  onNewSubjectChange(e) {
    this.setData({ subjectIndex: Number(e.detail.value) })
  },

  createCourse() {
    const title = String(this.data.newCourseTitle || '').trim()
    const subject = this.data.subjectOptions[this.data.subjectIndex]
    if (!title) {
      wx.showToast({ title: '请填写课程名称', icon: 'none' })
      return
    }
    if (!subject) {
      wx.showToast({ title: '请选择学科', icon: 'none' })
      return
    }
    const grade = this.data.selectedGrade
    if (!config.USE_MOCK) {
      wx.showLoading({ title: '创建课程...', mask: true })
      api.request('/courses', {
        method: 'POST',
        data: { subjectId: subject.id, grade: grade, title: title }
      }).then(() => app.refreshRemote())
        .then(() => {
          wx.hideLoading()
          this.setData({ showCourseForm: false, newCourseTitle: '' })
          this.loadCourses(grade)
          wx.showToast({ title: '课程已创建', icon: 'success' })
        })
        .catch(err => {
          wx.hideLoading()
          wx.showToast({ title: (err && err.msg) || '创建失败', icon: 'none' })
        })
      return
    }
    const mock = app.globalData.mock
    const user = app.globalData.userInfo
    const gradeItem = gradeHelper.getGradeItem(grade)
    const newId = nextId()
    mock.courses.unshift({
      id: newId,
      subjectId: subject.id,
      subjectCode: subject.code,
      subjectName: subject.name,
      grade: grade,
      gradeName: gradeItem ? gradeItem.name : '',
      title: title,
      intro: '',
      teacherId: user.id,
      teacherName: user.nickname,
      teacherShort: user.shortName,
      videoCount: 0,
      coverClass: `cover-${subject.code || 'other'}`,
      icon: subject.icon || 'cuIcon-video',
      status: 1
    })
    this.setData({ showCourseForm: false, newCourseTitle: '' })
    this.loadCourses(grade)
    wx.showToast({ title: '课程已创建（演示）', icon: 'success' })
  },

  onGradeChange(e) {
    const item = this.data.gradeOptions[Number(e.detail.value)]
    if (!item) return
    this.loadCourses(item.grade)
  },

  onAccessChange(e) {
    this.setData({ accessIndex: Number(e.detail.value) })
  },

  onPriceInput(e) {
    this.setData({ price: e.detail.value })
  },

  onUnload() {
    if (this.timer) clearInterval(this.timer)
  },

  onCourseChange(e) {
    this.setData({ courseIndex: Number(e.detail.value) })
  },

  onTitleInput(e) {
    this.setData({ title: e.detail.value })
  },

  onDescInput(e) {
    this.setData({ description: e.detail.value })
  },

  chooseCover() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      success: (res) => {
        this.setData({ coverUrl: res.tempFiles[0].tempFilePath })
      }
    })
  },

  chooseVideo() {
    wx.chooseMessageFile({
      count: 1,
      type: 'video',
      success: (res) => {
        const file = res.tempFiles[0]
        this.setData({
          fileName: file.name,
          filePath: file.path,
          fileSize: file.size,
          fileSizeText: formatSize(file.size),
          uploaded: false,
          uploadProgress: 0
        })
      },
      fail: () => {
        wx.chooseVideo({
          sourceType: ['album', 'camera'],
          maxDuration: 60,
          success: (res) => {
            this.setData({
              fileName: '教学视频.mp4',
              filePath: res.tempFilePath,
              fileSize: res.size,
              fileSizeText: formatSize(res.size),
              uploaded: false,
              uploadProgress: 0
            })
          },
          fail: () => wx.showToast({ title: '已取消选择', icon: 'none' })
        })
      }
    })
  },

  startUpload() {
    if (this.data.uploading) return
    if (!this.data.fileName) {
      wx.showToast({ title: '请先选择视频文件', icon: 'none' })
      return
    }
    if (!config.USE_MOCK) {
      this.startRealUpload()
      return
    }
    this.setData({ uploading: true, uploaded: false, uploadProgress: 0 })
    this.timer = setInterval(() => {
      let progress = this.data.uploadProgress + Math.floor(Math.random() * 9) + 6
      if (progress >= 100) {
        progress = 100
        clearInterval(this.timer)
        this.timer = null
        this.setData({ uploading: false, uploaded: true, uploadProgress: 100 })
        wx.showToast({ title: '上传完成（演示）', icon: 'success' })
      } else {
        this.setData({ uploadProgress: progress })
      }
    }, 320)
  },

  publish() {
    if (!config.USE_MOCK) {
      this.publishReal()
      return
    }
    if (!this.data.uploaded) {
      wx.showToast({ title: '请先上传视频', icon: 'none' })
      return
    }
    if (!this.data.title) {
      wx.showToast({ title: '请填写视频标题', icon: 'none' })
      return
    }
    const accessOption = this.data.accessOptions[this.data.accessIndex]
    if (!this.data.courses[this.data.courseIndex]) {
      wx.showToast({ title: '请选择课程', icon: 'none' })
      return
    }
    if ((accessOption.value === 2 || accessOption.value === 3) && String(this.data.price).trim() === '') {
      wx.showToast({ title: '请填写价格（0 元表示免费）', icon: 'none' })
      return
    }
    wx.showLoading({ title: '提交上架...', mask: true })
    setTimeout(() => {
      wx.hideLoading()
      const course = this.data.courses[this.data.courseIndex] || this.data.courses[0]
      if (course) {
        const mock = app.globalData.mock
        const user = app.globalData.userInfo
        const accessMap = {
          0: { text: '免费', cls: 'bg-green' },
          1: { text: 'VIP', cls: 'bg-orange' },
          2: { text: '系列', cls: 'bg-purple' },
          3: { text: '单买', cls: 'bg-blue' }
        }
        let accessConf = accessMap[accessOption.value] || accessMap[0]
        const price = Number(this.data.price || 0)
        if (price === 0 && accessOption.value === 2) accessConf = { text: '免费系列', cls: 'bg-green' }
        if (price === 0 && accessOption.value === 3) accessConf = { text: '免费单课', cls: 'bg-green' }
        const videoId = nextId()
        const newVideo = {
          id: videoId,
          courseId: course.id,
          subjectCode: course.subjectCode,
          subjectName: course.subjectName,
          grade: this.data.selectedGrade,
          gradeName: this.data.selectedGradeName,
          teacherId: user.id,
          teacherName: user.nickname,
          teacherShort: user.shortName,
          title: this.data.title,
          description: this.data.description,
          duration: 0,
          durationText: '--:--',
          views: 0,
          coverClass: course.coverClass,
          icon: course.icon,
          accessType: accessOption.value,
          accessText: accessConf.text,
          accessClass: accessConf.cls,
          progress: 0,
          status: 1,
          uploadDate: '2026-12-12',
          courseTitle: course.title
        }
        mock.videos.unshift(newVideo)
        course.videoCount = Number(course.videoCount || 0) + 1
        mock.teacherVideos.unshift({
          id: videoId,
          teacherId: user.id,
          title: this.data.title,
          courseTitle: course.title,
          grade: this.data.selectedGrade,
          gradeName: this.data.selectedGradeName,
          accessType: accessOption.value,
          accessText: accessConf.text,
          accessClass: accessConf.cls,
          price,
          status: 1,
          statusText: '已上架',
          statusClass: 'bg-green',
          views: 0,
          durationText: '--:--',
          coverClass: course.coverClass,
          icon: course.icon,
          uploadDate: '2026-12-12'
        })
        if (accessOption.value === 2 || accessOption.value === 3) {
          const productType = accessOption.value
          const refId = productType === 2 ? course.id : videoId
          const productTitle = productType === 2
            ? `${course.title}（系列）`
            : `${this.data.title}（单视频）`
          let product = mock.products.find(p => p.type === productType && p.refId === refId && p.status !== 0)
          if (product) {
            product.price = price
            product.title = productTitle
            product.status = 1
          } else {
            mock.products.push({
              id: nextId(),
              type: productType,
              refId,
              title: productTitle,
              price,
              originalPrice: 0,
              durationDays: 0,
              status: 1,
              sort: 99
            })
          }
        }
      }
      wx.showToast({ title: '已提交上架（演示）', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 800)
    }, 600)
  },

  readChunk(filePath, position, length) {
    return new Promise((resolve, reject) => {
      wx.getFileSystemManager().readFile({
        filePath,
        position,
        length,
        success: res => resolve(res.data),
        fail: reject
      })
    })
  },

  writeTempChunk(index, data) {
    return new Promise((resolve, reject) => {
      const filePath = `${wx.env.USER_DATA_PATH}/upload-chunk-${Date.now()}-${index}.part`
      wx.getFileSystemManager().writeFile({
        filePath,
        data,
        success: () => resolve(filePath),
        fail: reject
      })
    })
  },

  async startRealUpload() {
    if (!this.data.filePath) {
      wx.showToast({ title: '请重新选择视频文件', icon: 'none' })
      return
    }
    const course = this.data.courses[this.data.courseIndex]
    if (!course) { wx.showToast({ title: '请选择课程', icon: 'none' }); return }
    const chunkSize = config.CHUNK_SIZE
    const fileSize = Number(this.data.fileSize) || 0
    const totalChunks = Math.max(1, Math.ceil(fileSize / chunkSize))
    this.setData({ uploading: true, uploaded: false, uploadProgress: 1 })
    wx.showLoading({ title: '创建上传任务...', mask: true })
    try {
      const init = await api.request('/upload/init', {
        method: 'POST',
        data: {
          fileName: this.data.fileName,
          fileSize,
          totalChunks,
          chunkSize,
          subjectId: course.subjectId,
          courseId: course.id,
          fileType: 'video'
        }
      })
      wx.hideLoading()
      this.remoteUploadId = init.uploadId
      for (let index = 0; index < totalChunks; index += 1) {
        const position = index * chunkSize
        const length = Math.min(chunkSize, fileSize - position)
        const buffer = await this.readChunk(this.data.filePath, position, length)
        const chunkPath = await this.writeTempChunk(index, buffer)
        await api.uploadFile('/upload/chunk', chunkPath, 'chunk', {
          uploadId: init.uploadId,
          index: String(index)
        })
        try { wx.getFileSystemManager().unlinkSync(chunkPath) } catch (e) { /* ignore */ }
        this.setData({ uploadProgress: Math.round((index + 1) / totalChunks * 100) })
      }
      this.setData({ uploading: false, uploaded: true, uploadProgress: 100 })
      wx.showToast({ title: '分片上传完成', icon: 'success' })
    } catch (err) {
      wx.hideLoading()
      this.setData({ uploading: false, uploaded: false })
      wx.showToast({ title: (err && err.msg) || '上传失败', icon: 'none' })
    }
  },

  async publishReal() {
    if (!this.data.uploaded || !this.remoteUploadId) {
      wx.showToast({ title: '请先上传视频', icon: 'none' })
      return
    }
    if (!this.data.title.trim()) {
      wx.showToast({ title: '请填写视频标题', icon: 'none' })
      return
    }
    const accessOption = this.data.accessOptions[this.data.accessIndex]
    const paid = accessOption.value === 2 || accessOption.value === 3
    if (paid && !this.data.price) {
      wx.showToast({ title: '请填写价格（0 元表示免费）', icon: 'none' })
      return
    }
    wx.showLoading({ title: '创建视频...', mask: true })
    try {
      let coverUrl = ''
      if (this.data.coverUrl) {
        const cover = await api.uploadFile('/upload/image', this.data.coverUrl, 'file')
        coverUrl = cover.relativeUrl
      }
      await api.request('/upload/complete', {
        method: 'POST',
        data: {
          uploadId: this.remoteUploadId,
          title: this.data.title.trim(),
          description: this.data.description || '',
          coverUrl,
          accessType: accessOption.value,
          price: paid ? Number(this.data.price) : 0,
          duration: 0
        }
      })
      await app.refreshRemote()
      wx.hideLoading()
      wx.showToast({ title: '视频已创建，请在“我的视频”上架', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 800)
    } catch (err) {
      wx.hideLoading()
      wx.showToast({ title: (err && err.msg) || '创建失败', icon: 'none' })
    }
  },

  copyPcCode() {
    wx.setClipboardData({
      data: this.data.pcCode,
      success: () => wx.showToast({ title: '上传码已复制', icon: 'none' })
    })
  },

  refreshPcCode(silent) {
    if (!config.USE_MOCK) {
      api.request('/upload/ticket', { method: 'POST', data: {} })
        .then(data => {
          this.setData({ pcCode: data.code, pcExpiresAt: data.expiresAt, pcWebUrl: data.webUrl || this.data.pcUrl })
          if (!silent) wx.showToast({ title: '已生成上传码', icon: 'none' })
        })
        .catch(err => {
          if (!silent) wx.showToast({ title: (err && err.msg) || '生成失败', icon: 'none' })
        })
      return
    }
    this.setData({ pcCode: randomCode() })
    wx.showToast({ title: '已刷新上传码', icon: 'none' })
  },

  checkAudit() {
    wx.showToast({ title: '演示：管理员通过后自动解锁', icon: 'none' })
  },

  openPcUpload() {
    wx.setClipboardData({
      data: this.data.pcUrl,
      success: () => {
        wx.showModal({
          title: '电脑上传',
          content: '上传页链接已复制，请在电脑浏览器打开，并输入上方 6 位上传码。',
          showCancel: false,
          confirmText: '知道了'
        })
      }
    })
  }
})
