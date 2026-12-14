(function () {
  const API_BASE = window.location.protocol === 'file:' ? 'http://127.0.0.1:3100/api' : '/api'
  const CHUNK_SIZE = 5 * 1024 * 1024

  const codePanel = document.getElementById('code-panel')
  const uploadPanel = document.getElementById('upload-panel')
  const codeInput = document.getElementById('code')
  const codeError = document.getElementById('code-error')
  const verifyBtn = document.getElementById('verify')
  const usedCode = document.getElementById('used-code')
  const teacherName = document.getElementById('teacher-name')
  const logoutBtn = document.getElementById('logout')

  const dropzone = document.getElementById('dropzone')
  const fileInput = document.getElementById('file')
  const fileInfo = document.getElementById('file-info')
  const fileName = document.getElementById('file-name')
  const fileSize = document.getElementById('file-size')
  const removeFileBtn = document.getElementById('remove-file')
  const progressWrap = document.getElementById('progress-wrap')
  const progressLabel = document.getElementById('progress-label')
  const progressPct = document.getElementById('progress-pct')
  const barFill = document.getElementById('bar-fill')
  const uploadBtn = document.getElementById('upload')
  const uploadError = document.getElementById('upload-error')
  const success = document.getElementById('success')
  const titleInput = document.getElementById('title')
  const accessSelect = document.getElementById('access')
  const priceWrap = document.getElementById('price-wrap')
  const priceInput = document.getElementById('price')
  const gradeSelect = document.getElementById('grade')
  const subjectSelect = document.getElementById('subject')
  const courseSelect = document.getElementById('course')

  const GRADE_NAMES = {
    1: '一年级', 2: '二年级', 3: '三年级', 4: '四年级', 5: '五年级', 6: '六年级',
    7: '七年级', 8: '八年级', 9: '九年级', 10: '高一', 11: '高二', 12: '高三'
  }

  let selectedFile = null
  let uploadToken = ''
  let courses = []

  function formatSize(bytes) {
    if (!bytes) return '0 MB'
    const mb = bytes / 1024 / 1024
    return mb >= 100 ? `${mb.toFixed(0)} MB` : `${mb.toFixed(1)} MB`
  }

  async function api(path, options) {
    const opts = options || {}
    const headers = Object.assign({}, opts.headers || {})
    if (uploadToken) headers.Authorization = `Bearer ${uploadToken}`
    if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(opts.json)
    }
    const response = await fetch(API_BASE + path, { method: opts.method || 'GET', headers, body: opts.body })
    const body = await response.json().catch(() => ({ code: response.status, msg: '服务返回异常' }))
    if (body.code !== 0) throw new Error(body.msg || '请求失败')
    return body.data
  }

  function option(value, label) {
    const el = document.createElement('option')
    el.value = String(value)
    el.textContent = label
    return el
  }

  function rebuildFilters() {
    const grades = [...new Set(courses.map(c => c.grade))].sort((a, b) => a - b)
    gradeSelect.innerHTML = ''
    grades.forEach(g => gradeSelect.appendChild(option(g, GRADE_NAMES[g] || `${g} 年级`)))
    if (grades.length) gradeSelect.value = String(grades[0])
    rebuildSubjects()
  }

  function rebuildSubjects() {
    const grade = Number(gradeSelect.value)
    const list = courses.filter(c => c.grade === grade)
    const subjectIds = [...new Set(list.map(c => c.subjectId))]
    subjectSelect.innerHTML = ''
    subjectIds.forEach(id => {
      const course = list.find(c => c.subjectId === id)
      subjectSelect.appendChild(option(id, course.subjectName || `学科 ${id}`))
    })
    rebuildCourses()
  }

  function rebuildCourses() {
    const grade = Number(gradeSelect.value)
    const subjectId = Number(subjectSelect.value)
    const list = courses.filter(c => c.grade === grade && c.subjectId === subjectId)
    courseSelect.innerHTML = ''
    list.forEach(c => courseSelect.appendChild(option(c.id, c.title)))
    if (!list.length) courseSelect.appendChild(option('', '暂无可选课程'))
  }

  function setFile(file) {
    if (!file) return
    if (!file.type || !file.type.startsWith('video/')) {
      alert('请选择视频文件（推荐 MP4）')
      return
    }
    if (file.size > 500 * 1024 * 1024) {
      alert('单个视频不能超过 500MB')
      return
    }
    selectedFile = file
    fileName.textContent = file.name
    fileSize.textContent = `${formatSize(file.size)} · 待上传`
    fileInfo.classList.remove('hidden')
    progressWrap.classList.add('hidden')
    success.classList.add('hidden')
    uploadError.textContent = ''
    uploadBtn.disabled = false
    barFill.style.width = '0%'
    progressPct.textContent = '0%'
  }

  function clearFile() {
    selectedFile = null
    fileInput.value = ''
    fileInfo.classList.add('hidden')
    progressWrap.classList.add('hidden')
    success.classList.add('hidden')
    uploadBtn.disabled = true
    uploadError.textContent = ''
    barFill.style.width = '0%'
    progressPct.textContent = '0%'
  }

  verifyBtn.addEventListener('click', async function () {
    const code = (codeInput.value || '').trim()
    if (!/^\d{6}$/.test(code)) {
      codeError.textContent = '请输入 6 位数字上传码'
      codeInput.focus()
      return
    }
    verifyBtn.disabled = true
    verifyBtn.textContent = '验证中…'
    codeError.textContent = ''
    try {
      const data = await api('/upload/ticket/redeem', { method: 'POST', json: { code } })
      uploadToken = data.uploadToken
      courses = data.courses || []
      if (!courses.length) throw new Error('该老师还没有可用课程，请先在小程序创建课程')
      usedCode.textContent = code
      teacherName.textContent = data.teacher.nickname || '老师'
      rebuildFilters()
      codePanel.classList.add('hidden')
      uploadPanel.classList.remove('hidden')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      setTimeout(() => titleInput.focus(), 250)
    } catch (err) {
      codeError.textContent = err.message || '上传码验证失败'
    } finally {
      verifyBtn.disabled = false
      verifyBtn.textContent = '验证并进入'
    }
  })

  codeInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') verifyBtn.click()
  })

  codeInput.addEventListener('input', function () {
    codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 6)
    codeError.textContent = ''
  })

  logoutBtn.addEventListener('click', function () {
    clearFile()
    uploadToken = ''
    courses = []
    codeInput.value = ''
    uploadPanel.classList.add('hidden')
    codePanel.classList.remove('hidden')
    codeInput.focus()
  })

  dropzone.addEventListener('click', function () { fileInput.click() })
  fileInput.addEventListener('change', function () { setFile(fileInput.files && fileInput.files[0]) })

  ;['dragenter', 'dragover'].forEach(function (name) {
    dropzone.addEventListener(name, function (e) {
      e.preventDefault()
      e.stopPropagation()
      dropzone.classList.add('drag')
    })
  })

  ;['dragleave', 'drop'].forEach(function (name) {
    dropzone.addEventListener(name, function (e) {
      e.preventDefault()
      e.stopPropagation()
      dropzone.classList.remove('drag')
    })
  })

  dropzone.addEventListener('drop', function (e) {
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]
    setFile(file)
  })

  removeFileBtn.addEventListener('click', clearFile)
  gradeSelect.addEventListener('change', rebuildSubjects)
  subjectSelect.addEventListener('change', rebuildCourses)
  accessSelect.addEventListener('change', function () {
    const paid = accessSelect.value === '2' || accessSelect.value === '3'
    priceWrap.classList.toggle('hidden', !paid)
  })

  uploadBtn.addEventListener('click', async function () {
    if (!selectedFile) { alert('请先选择视频文件'); return }
    if (!titleInput.value.trim()) { alert('请填写视频标题'); titleInput.focus(); return }
    const courseId = Number(courseSelect.value)
    const course = courses.find(c => c.id === courseId)
    if (!course) { alert('请选择课程'); return }
    const accessType = Number(accessSelect.value)
    const paid = accessType === 2 || accessType === 3
    if (paid && (priceInput.value === '' || Number(priceInput.value) < 0)) {
      alert('请填写系列/单视频价格（0 元表示免费）')
      priceInput.focus()
      return
    }

    uploadError.textContent = ''
    success.classList.add('hidden')
    uploadBtn.disabled = true
    uploadBtn.textContent = '上传中…'
    progressWrap.classList.remove('hidden')
    progressLabel.textContent = '创建上传会话…'
    barFill.style.width = '0%'
    progressPct.textContent = '0%'

    try {
      const totalChunks = Math.ceil(selectedFile.size / CHUNK_SIZE)
      const init = await api('/upload/init', {
        method: 'POST',
        json: {
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          totalChunks,
          chunkSize: CHUNK_SIZE,
          subjectId: course.subjectId,
          courseId: course.id,
          fileType: 'video'
        }
      })

      for (let index = 0; index < totalChunks; index += 1) {
        const start = index * CHUNK_SIZE
        const blob = selectedFile.slice(start, Math.min(start + CHUNK_SIZE, selectedFile.size))
        const form = new FormData()
        form.append('uploadId', init.uploadId)
        form.append('index', String(index))
        form.append('chunk', blob, 'chunk')
        progressLabel.textContent = `正在上传分片 ${index + 1}/${totalChunks}…`
        await api('/upload/chunk', { method: 'POST', body: form })
        const percent = Math.round((start + blob.size) / selectedFile.size * 100)
        barFill.style.width = `${percent}%`
        progressPct.textContent = `${percent}%`
      }

      progressLabel.textContent = '正在合并文件…'
      const completed = await api('/upload/complete', {
        method: 'POST',
        json: {
          uploadId: init.uploadId,
          title: titleInput.value.trim(),
          accessType,
          price: paid ? Number(priceInput.value) : 0,
          duration: 0
        }
      })
      barFill.style.width = '100%'
      progressPct.textContent = '100%'
      progressLabel.textContent = '上传完成'
      success.classList.remove('hidden')
      if (!completed.videoId) {
        uploadError.textContent = '文件已合并，但草稿视频创建失败，请回到小程序重试。'
      }
      clearFile()
      success.classList.remove('hidden')
      uploadBtn.textContent = '继续上传'
      uploadBtn.disabled = true
    } catch (err) {
      uploadError.textContent = err.message || '上传失败，请重试'
      progressLabel.textContent = '上传失败'
      uploadBtn.textContent = '重新上传'
      uploadBtn.disabled = false
    }
  })
})()
