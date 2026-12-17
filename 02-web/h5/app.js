/* 微课学堂 H5 网页版 - 原生 JS 单页应用 */
(function () {
  'use strict'

  const API = '/api'
  const TOKEN_KEY = 'qg_web_token'
  const USER_KEY = 'qg_web_user'
  const app = document.getElementById('app')
  const toastEl = document.getElementById('toast')

  const state = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: null,
    features: {},
    featuresLoaded: false,
    route: 'home'
  }

  try {
    const cached = localStorage.getItem(USER_KEY)
    if (cached) state.user = JSON.parse(cached)
  } catch (e) { /* ignore */ }

  // ---------- 基础工具 ----------
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }
  function media(url) {
    if (!url) return ''
    if (/^https?:\/\//i.test(url)) return url
    return url.charAt(0) === '/' ? url : '/' + url
  }
  function initial(name) {
    const text = String(name || '').trim()
    return text ? text.slice(0, 1) : '学'
  }
  function roleText(user) {
    if (!user) return ''
    return Number(user.role) === 9 ? '管理员' : Number(user.role) === 2 ? '老师' : '学生'
  }
  function roleClass(user) {
    if (!user) return ''
    return Number(user.role) === 9 ? 'admin' : Number(user.role) === 2 ? 'teacher' : ''
  }
  // 视角模式：学生只有学习模式；老师可切学习/老师；管理员可切学习/老师/管理员
  const MODE_KEY = 'qg_web_view_mode'
  function baseRole() {
    return state.user ? Number(state.user.role) : 1
  }
  function modeOptions() {
    const r = baseRole()
    if (r === 2) return [{ key: 'study', name: '学习模式' }, { key: 'work', name: '老师模式' }]
    if (r === 9) return [{ key: 'study', name: '学习模式' }, { key: 'teacher', name: '老师模式' }, { key: 'manage', name: '管理员模式' }]
    return [{ key: 'study', name: '学习模式' }]
  }
  function getViewMode() {
    const opts = modeOptions()
    const saved = localStorage.getItem(MODE_KEY) || ''
    if (opts.some(function (o) { return o.key === saved })) return saved
    const r = baseRole()
    return r === 2 ? 'work' : r === 9 ? 'manage' : 'study'
  }
  function setViewMode(mode) {
    if (!modeOptions().some(function (o) { return o.key === mode })) return false
    localStorage.setItem(MODE_KEY, mode)
    return true
  }
  function viewRole() {
    const r = baseRole()
    if (r !== 2 && r !== 9) return 'student'
    const mode = getViewMode()
    if (mode === 'study') return 'student'
    if (mode === 'manage') return 'admin'
    return 'teacher'
  }
  function formatDate(value) {
    if (!value) return ''
    return String(value).replace('T', ' ').slice(0, 16)
  }
  function formatSeconds(sec) {
    const total = Math.max(0, Math.floor(Number(sec) || 0))
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    return (h ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
  }
  function accessLabel(video) {
    const type = Number(video.accessType)
    return type === 0 ? '免费' : type === 1 ? 'VIP' : type === 2 ? '系列' : '单买'
  }
  function accessBadge(video) {
    const type = Number(video.accessType)
    return type === 0 ? 'green' : type === 1 ? 'orange' : type === 2 ? 'purple' : ''
  }
  function toast(message, ms) {
    toastEl.textContent = message
    toastEl.classList.add('show')
    clearTimeout(toast._timer)
    toast._timer = setTimeout(function () { toastEl.classList.remove('show') }, ms || 2200)
  }
  function promptValue(title, placeholder, value) {
    return window.prompt(title, value || '')
  }

  // ---------- API ----------
  async function api(path, options) {
    options = options || {}
    const headers = Object.assign({ Accept: 'application/json' }, options.headers || {})
    let body = options.body
    if (body && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(body)
    }
    if (state.token) headers.Authorization = 'Bearer ' + state.token
    const res = await fetch(API + path, { method: options.method || 'GET', headers: headers, body: body })
    let json = null
    try { json = await res.json() } catch (e) { throw new Error('服务器返回异常') }
    if (!res.ok || !json || json.code !== 0) {
      if (res.status === 401) {
        clearSession()
      }
      throw new Error((json && json.msg) || '请求失败')
    }
    return json.data
  }
  function clearSession() {
    state.token = ''
    state.user = null
    state.features = {}
    state.featuresLoaded = false
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  }
  function logout() {
    clearSession()
    location.hash = '#/login'
    renderLogin()
  }
  async function loadFeatures() {
    try {
      if (Number(state.user.role) === 9) {
        const list = await api('/admin/features')
        state.features = {}
        ;(list || []).forEach(function (f) { state.features[f.key] = !!f.enabled })
      } else {
        const cfg = await api('/ai/config')
        state.features = {}
        ;((cfg && cfg.features) || []).forEach(function (f) { state.features[f.key] = !!f.available })
      }
    } catch (e) {
      state.features = {}
    }
    state.featuresLoaded = true
  }
  function paymentEnabled() {
    return state.features.payment_enabled === true
  }
  function visibleVideo(v) {
    return paymentEnabled() || [0, 1].indexOf(Number(v.accessType)) > -1
  }

  // ---------- Layout ----------
  function navItems() {
    const items = [
      ['home', '首页'],
      ['courses', '课程'],
      ['classes', '班级'],
      ['homework', '作业']
    ]
    if (Number(state.user.role) === 9 && viewRole() === 'admin') items.push(['admin', '管理'])
    items.push(['me', '我的'])
    return items
  }
  function shell(active, content) {
    const user = state.user
    const nav = navItems().map(function (item) {
      return '<a href="#/' + item[0] + '" class="' + (active === item[0] ? 'active' : '') + '">' + item[1] + '</a>'
    }).join('')
    return '' +
      '<header class="topbar"><div class="topbar-inner">' +
        '<a class="brand" href="#/home"><span class="brand-icon">微</span><span>微课学堂</span></a>' +
        '<nav class="nav">' + nav + '</nav>' +
        '<div class="user-chip">' +
          '<span class="role-badge ' + roleClass(user) + '">' + esc(roleText(user)) + '</span>' +
          '<b>' + esc(user.nickname || '用户') + '</b>' +
          '<button class="btn btn-light btn-sm" type="button" id="logout-btn">退出</button>' +
        '</div>' +
      '</div></header>' +
      '<main class="container">' + content + '</main>'
  }
  function setPage(active, content) {
    app.innerHTML = shell(active, content)
    const logoutBtn = document.getElementById('logout-btn')
    if (logoutBtn) logoutBtn.addEventListener('click', logout)
  }
  function setLogin(html) {
    app.innerHTML = html
  }
  function loadingPage(active) {
    setPage(active, '<div class="loading">加载中...</div>')
  }

  // ---------- Login ----------
  function renderLogin() {
    setLogin('' +
      '<div class="login-wrap"><div class="login-card">' +
        '<div class="brand"><span class="brand-icon">微</span><span>微课学堂</span></div>' +
        '<h1>网页版登录</h1>' +
        '<p class="muted">使用访问码进入网页版，体验学生 / 老师 / 管理员功能</p>' +
        '<form id="login-form">' +
          '<div class="field"><label>网页访问码</label><input class="input" id="login-key" type="password" placeholder="请输入访问码" autocomplete="off" required></div>' +
          '<div class="field"><label>登录身份</label><select class="input" id="login-role">' +
            '<option value="student">学生（默认）</option>' +
            '<option value="teacher">老师（已审核）</option>' +
            '<option value="admin">管理员</option>' +
          '</select></div>' +
          '<button class="btn btn-block" type="submit" id="login-btn">进入微课学堂</button>' +
        '</form>' +
        '<div class="login-tip">访问码由管理员提供；网页版用于电脑端体验与内部测试。</div>' +
      '</div></div>')
    const form = document.getElementById('login-form')
    form.addEventListener('submit', async function (e) {
      e.preventDefault()
      const key = document.getElementById('login-key').value.trim()
      const role = document.getElementById('login-role').value
      const btn = document.getElementById('login-btn')
      if (!key) { toast('请输入访问码'); return }
      btn.disabled = true
      btn.textContent = '登录中...'
      try {
        const data = await api('/auth/web-login', { method: 'POST', body: { key: key, role: role } })
        state.token = data.token
        state.user = data.user
        state.featuresLoaded = false
        localStorage.setItem(TOKEN_KEY, state.token)
        localStorage.setItem(USER_KEY, JSON.stringify(state.user))
        await loadFeatures()
        location.hash = '#/home'
        if (location.hash === '#/home') render()
        toast('登录成功')
      } catch (err) {
        btn.disabled = false
        btn.textContent = '进入微课学堂'
        toast(err.message || '登录失败')
      }
    })
  }

  // ---------- Router ----------
  async function render() {
    const hash = location.hash || '#/home'
    const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
    const page = parts[0] || 'home'
    state.route = page
    if (!state.token) { renderLogin(); return }
    if (!state.user) {
      try {
        const data = await api('/user/me')
        state.user = data.user
        localStorage.setItem(USER_KEY, JSON.stringify(state.user))
      } catch (e) { clearSession(); renderLogin(); return }
    }
    if (!state.featuresLoaded) await loadFeatures()
    loadingPage(page)
    try {
      switch (page) {
        case 'home': await renderHome(); break
        case 'courses': await renderCourses(); break
        case 'course': await renderCourse(parts[1]); break
        case 'video': await renderVideo(parts[1]); break
        case 'classes': await renderClasses(); break
        case 'class': await renderClass(parts[1]); break
        case 'homework': await renderHomework(); break
        case 'homework-detail': await renderHomeworkDetail(parts[1]); break
        case 'me': await renderMe(); break
        case 'admin': await renderAdmin(); break
        default: location.hash = '#/home'
      }
    } catch (err) {
      if (!state.token) { renderLogin(); return }
      setPage(page, '<div class="card card-pad"><div class="alert">' + esc(err.message || '加载失败') + '</div><div class="mt-12"><a class="btn btn-light" href="#/home">返回首页</a></div></div>')
    }
  }

  // ---------- Components ----------
  function courseCard(c) {
    const cover = c.cover ? '<img src="' + esc(media(c.cover)) + '" alt="">' : ''
    return '' +
      '<a class="card course-card" href="#/course/' + c.id + '">' +
        '<div class="cover">' + cover + '<span>' + esc(c.title) + '</span></div>' +
        '<div class="card-pad">' +
          '<div class="row wrap" style="margin-bottom:8px;">' +
            '<span class="badge">' + esc(c.subjectName || '课程') + '</span>' +
            '<span class="badge gray">' + esc(c.gradeName || (c.grade + '年级')) + '</span>' +
            '<span class="badge gray">' + (c.videoCount || 0) + ' 个视频</span>' +
          '</div>' +
          '<h3>' + esc(c.title) + '</h3>' +
          '<p>' + esc(c.intro || '暂无课程简介') + '</p>' +
          '<div class="row-between mt-12"><span class="small muted">' + esc(c.teacherName || '老师') + '</span><span class="btn btn-light btn-sm">查看课程</span></div>' +
        '</div>' +
      '</a>'
  }
  function videoRow(v) {
    const cover = v.coverUrl ? '<img src="' + esc(media(v.coverUrl)) + '" alt="">' : ''
    const lock = v.locked ? '<span class="badge orange">' + esc(v.accessText || accessLabel(v)) + ' · 未解锁</span>' : '<span class="badge ' + accessBadge(v) + '">' + esc(v.accessText || accessLabel(v)) + '</span>'
    return '' +
      '<a class="video-item" href="#/video/' + v.id + '">' +
        '<div class="video-thumb">' + cover + (cover ? '' : '▶') + '</div>' +
        '<div class="list-main">' +
          '<h4>' + esc(v.title) + '</h4>' +
          '<p>' + esc(v.courseTitle || '') + ' · ' + esc(v.teacherName || '老师') + '</p>' +
          '<div class="row wrap mt-12">' + lock + '<span class="badge gray">' + esc(v.gradeName || '') + (v.duration ? ' · ' + Math.max(1, Math.round(v.duration / 60)) + ' 分钟' : '') + '</span></div>' +
        '</div>' +
      '</a>'
  }

  // ---------- Home ----------
  async function renderHome() {
    const user = state.user
    const view = viewRole()
    const grade = Number(user.grade) || Number(sessionStorage.getItem('h5_grade')) || 8
    loadingPage('home')
    const isTeacherOrAdmin = Number(user.role) === 2 || Number(user.role) === 9
    const results = await Promise.all([
      api('/courses?grade=' + grade),
      api('/videos?grade=' + grade + '&limit=8'),
      api('/classes'),
      api('/homework?page=1&pageSize=5'),
      isTeacherOrAdmin ? api('/teacher/stats') : Promise.resolve(null),
      Number(user.role) === 9 ? api('/admin/stats') : Promise.resolve(null)
    ])
    const courses = results[0] || []
    const videos = (results[1] || []).filter(visibleVideo)
    let classes = results[2] || []
    let homework = (results[3] && results[3].list) || []
    const teacherStats = results[4]
    const adminStats = results[5]
    // 学习模式按学生视角展示；老师/管理员未加入班级时展示空列表
    if (view === 'student' && Number(user.role) !== 1) {
      classes = []
      homework = []
    } else if (view === 'teacher' && Number(user.role) === 9) {
      classes = classes.filter(function (c) { return Number(c.teacherId) === Number(user.id) })
      homework = homework.filter(function (h) { return Number(h.teacherId) === Number(user.id) })
    }
    let heroStats = ''
    if (view === 'admin' && adminStats) {
      heroStats = '<div class="hero-stats">' +
        '<div class="hero-stat"><b>' + adminStats.userCount + '</b><span>用户</span></div>' +
        '<div class="hero-stat"><b>' + adminStats.teacherCount + '</b><span>入驻老师</span></div>' +
        '<div class="hero-stat"><b>' + adminStats.pendingTeacher + '</b><span>待审核老师</span></div>' +
        '<div class="hero-stat"><b>' + adminStats.videoCount + '</b><span>视频</span></div>' +
        '<div class="hero-stat"><b>' + adminStats.classCount + '</b><span>班级</span></div>' +
      '</div>'
    } else if (view === 'teacher' && teacherStats) {
      heroStats = '<div class="hero-stats">' +
        '<div class="hero-stat"><b>' + teacherStats.videoCount + '</b><span>我的视频</span></div>' +
        '<div class="hero-stat"><b>' + teacherStats.classCount + '</b><span>我的班级</span></div>' +
        '<div class="hero-stat"><b>' + teacherStats.pendingGrade + '</b><span>待批改</span></div>' +
        '<div class="hero-stat"><b>' + teacherStats.studentCount + '</b><span>学生</span></div>' +
      '</div>'
    } else {
      heroStats = '<div class="hero-stats">' +
        '<div class="hero-stat"><b>' + classes.length + '</b><span>我的班级</span></div>' +
        '<div class="hero-stat"><b>' + homework.length + '</b><span>最近作业</span></div>' +
        '<div class="hero-stat"><b>' + (grade + '年级') + '</b><span>当前年级</span></div>' +
      '</div>'
    }
    const content = '' +
      '<div class="hero">' +
        '<h1>你好，' + esc(user.nickname || '同学') + '</h1>' +
        '<p>' + esc(roleText(user)) + (view === 'student' ? ' · 学习模式' : view === 'teacher' ? ' · 老师模式' : ' · 管理员模式') + (grade ? ' · ' + grade + '年级' : '') + ' · 欢迎来到微课学堂网页版</p>' +
        heroStats +
      '</div>' +
      (view === 'teacher' ? '<div class="alert blue mt-18">老师上传视频请使用 <a href="/upload/" target="_blank" style="text-decoration:underline;">电脑上传页</a>；网页版支持建班、布置作业、批改。模式可在「我的」里切换。</div>' : '') +
      '<div class="page-head mt-24"><div><h1 style="font-size:22px;">最新课程</h1><p>' + grade + '年级 · 共 ' + courses.length + ' 门</p></div><a class="btn btn-light btn-sm" href="#/courses">全部课程</a></div>' +
      (courses.length ? '<div class="grid grid-3">' + courses.slice(0, 6).map(courseCard).join('') + '</div>' : '<div class="card empty">当前年级暂无课程</div>') +
      '<div class="page-head mt-24"><div><h1 style="font-size:22px;">最新视频</h1><p>免费 / VIP 内容可直接在线学习</p></div></div>' +
      (videos.length ? '<div class="grid grid-2">' + videos.slice(0, 6).map(videoRow).join('') + '</div>' : '<div class="card empty">暂无视频</div>') +
      '<div class="grid grid-2 mt-24">' +
        '<div class="card card-pad"><div class="row-between"><h2 class="card-title">我的班级</h2><a class="btn btn-light btn-sm" href="#/classes">全部</a></div>' +
          (classes.length ? '<div class="list">' + classes.slice(0, 3).map(function (c) {
            return '<a class="list-item" href="#/class/' + c.id + '"><div class="list-icon" style="background:linear-gradient(135deg,#0ea5e9,#06b6d4);">班</div><div class="list-main"><b>' + esc(c.name) + '</b><span>' + esc(c.teacherName || '') + ' · ' + (c.memberCount || 0) + ' 人</span></div></a>'
          }).join('') + '</div>' : '<div class="empty">还没有加入班级</div>') + '</div>' +
        '<div class="card card-pad"><div class="row-between"><h2 class="card-title">最近作业</h2><a class="btn btn-light btn-sm" href="#/homework">全部</a></div>' +
          (homework.length ? '<div class="list">' + homework.slice(0, 3).map(function (h) {
            return '<a class="list-item" href="#/homework-detail/' + h.id + '"><div class="list-icon" style="background:linear-gradient(135deg,#f59e0b,#f97316);">作</div><div class="list-main"><b>' + esc(h.title) + '</b><span>' + esc(h.className || '') + ' · ' + esc(h.subjectName || '') + '</span></div></a>'
          }).join('') + '</div>' : '<div class="empty">暂无作业</div>') + '</div>' +
      '</div>'
    setPage('home', content)
  }

  // ---------- Courses ----------
  async function renderCourses() {
    loadingPage('courses')
    const user = state.user
    let grade = Number(sessionStorage.getItem('h5_grade')) || Number(user.grade) || 8
    const grades = await api('/grades')
    if (!grades.some(function (g) { return Number(g.grade) === grade })) grade = 8
    const subjects = await api('/grades/' + grade + '/subjects')
    const selectedSubject = Number(sessionStorage.getItem('h5_subject')) || 0
    const results = await Promise.all([
      api('/courses?grade=' + grade + (selectedSubject ? '&subjectId=' + selectedSubject : '')),
      api('/videos?grade=' + grade + '&limit=100')
    ])
    let courses = results[0] || []
    const visibleCourseIds = {}
    ;(results[1] || []).forEach(function (v) { if (visibleVideo(v)) visibleCourseIds[v.courseId] = true })
    if (!paymentEnabled()) courses = courses.filter(function (c) { return visibleCourseIds[c.id] })
    const content = '' +
      '<div class="page-head"><div><h1>课程中心</h1><p>按年级和学科浏览课程</p></div></div>' +
      '<div class="filters">' +
        '<select class="input" id="course-grade">' + grades.map(function (g) {
          return '<option value="' + g.grade + '"' + (Number(g.grade) === grade ? ' selected' : '') + '>' + esc(g.name) + '</option>'
        }).join('') + '</select>' +
        '<button class="chip ' + (selectedSubject === 0 ? 'active' : '') + '" data-subject="0" type="button">全部</button>' +
        subjects.map(function (s) {
          return '<button class="chip ' + (selectedSubject === Number(s.id) ? 'active' : '') + '" data-subject="' + s.id + '" type="button">' + esc(s.name) + '</button>'
        }).join('') +
      '</div>' +
      (courses.length ? '<div class="grid grid-3">' + courses.map(courseCard).join('') + '</div>' : '<div class="card empty">该分类暂无课程</div>')
    setPage('courses', content)
    const gradeSel = document.getElementById('course-grade')
    gradeSel.addEventListener('change', function () {
      sessionStorage.setItem('h5_grade', gradeSel.value)
      sessionStorage.removeItem('h5_subject')
      renderCourses()
    })
    app.querySelectorAll('[data-subject]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        sessionStorage.setItem('h5_subject', btn.getAttribute('data-subject'))
        renderCourses()
      })
    })
  }

  async function renderCourse(id) {
    loadingPage('courses')
    const data = await api('/courses/' + id)
    const course = data.course
    const videos = (data.videos || []).filter(visibleVideo)
    const cover = course.cover ? '<img src="' + esc(media(course.cover)) + '" alt="">' : ''
    const content = '' +
      '<div class="row small muted" style="margin-bottom:14px;"><a href="#/courses">课程中心</a><span>/</span><span>' + esc(course.title) + '</span></div>' +
      '<div class="card">' +
        '<div class="cover" style="aspect-ratio:21/7;">' + cover + '<span style="font-size:28px;">' + esc(course.title) + '</span></div>' +
        '<div class="card-pad">' +
          '<div class="row wrap" style="margin-bottom:10px;">' +
            '<span class="badge">' + esc(course.subjectName || '') + '</span>' +
            '<span class="badge gray">' + (course.grade || '') + '年级</span>' +
            '<span class="badge gray">' + (course.teacherName || '') + '</span>' +
          '</div>' +
          '<p class="muted" style="margin:0 0 18px;line-height:1.8;">' + esc(course.intro || '暂无课程简介') + '</p>' +
          '<h2 class="card-title">课程视频（' + videos.length + '）</h2>' +
          (videos.length ? '<div class="grid grid-2">' + videos.map(videoRow).join('') + '</div>' : '<div class="empty">该课程暂无已上架视频</div>') +
        '</div>' +
      '</div>'
    setPage('courses', content)
  }

  // ---------- Video ----------
  async function renderVideo(id) {
    loadingPage('courses')
    const video = await api('/videos/' + id)
    const user = state.user
    const payment = paymentEnabled()
    const hiddenPurchase = !payment && [2, 3].indexOf(Number(video.accessType)) > -1
    const canPlay = !hiddenPurchase && !video.locked && !!video.videoUrl
    let body = ''
    if (canPlay) {
      body = '<div class="video-shell"><video id="player" controls playsinline preload="metadata" poster="' + esc(media(video.coverUrl || video.cover || '')) + '" src="' + esc(media(video.videoUrl)) + '"></video></div>' +
        '<div id="time-tip" class="alert blue mt-12 hidden"></div>'
    } else {
      const reason = hiddenPurchase ? '该内容暂未开放购买' : (video.access && video.access.reason) || '暂不可观看'
      body = '<div class="video-shell"><div class="video-lock"><div><div class="lock-icon">🔒</div><div style="font-size:18px;font-weight:700;">' + esc(reason) + '</div>' +
        (Number(video.accessType) === 1 && !hiddenPurchase ? '<div class="mt-12"><a class="btn btn-white" href="#/me">去领取阅读时长</a></div>' : '') +
        '</div></div></div>'
    }
    const meta = '' +
      '<div class="card card-pad mt-18">' +
        '<div class="video-meta">' +
          '<span class="badge ' + accessBadge(video) + '">' + esc(video.accessText || accessLabel(video)) + '</span>' +
          '<span class="badge gray">' + esc(video.gradeName || '') + '</span>' +
          '<span class="badge gray">' + esc(video.subjectName || '') + '</span>' +
          (video.locked ? '<span class="badge red">未解锁</span>' : '') +
        '</div>' +
        '<h1 style="font-size:25px;margin:14px 0 6px;">' + esc(video.title) + '</h1>' +
        '<div class="muted small">' + esc(video.courseTitle || '') + ' · ' + esc(video.teacherName || '') + ' · ' + (video.viewCount || 0) + ' 次播放</div>' +
        '<div style="margin-top:14px;color:#4b5563;line-height:1.8;">' + esc(video.description || '') + '</div>' +
        '<div class="row mt-18 wrap">' +
          (video.courseId ? '<a class="btn btn-light btn-sm" href="#/course/' + video.courseId + '">返回课程</a>' : '') +
          '<a class="btn btn-outline btn-sm" href="#/homework">查看作业</a>' +
        '</div>' +
      '</div>'
    const content = '' +
      '<div class="row small muted" style="margin-bottom:14px;"><a href="#/courses">课程中心</a><span>/</span><span>' + esc(video.courseTitle || '视频') + '</span></div>' +
      body + meta
    setPage('courses', content)
    if (!canPlay) return

    const player = document.getElementById('player')
    const tip = document.getElementById('time-tip')
    let sessionId = null
    let timer = null
    let ended = false
    let lastSave = 0

    function updateTip(balance) {
      if (!tip) return
      if (video.access && video.access.timeRequired) {
        tip.classList.remove('hidden')
        tip.textContent = 'VIP 视频按播放时间扣减阅读时长，当前剩余：' + formatSeconds(balance)
      }
    }
    if (video.access && video.access.timeRequired) {
      tip.classList.remove('hidden')
      tip.textContent = 'VIP 视频按播放时间扣减阅读时长；开始播放后自动扣减。'
    }
    async function startSession() {
      if (sessionId) return
      const data = await api('/time/session/start', { method: 'POST', body: { videoId: video.id } })
      sessionId = data.sessionId
      updateTip(data.balance)
      if (data.timeRequired && !data.exempt) {
        timer = setInterval(async function () {
          if (!sessionId) return
          try {
            const res = await api('/time/session/heartbeat', { method: 'POST', body: { sessionId: sessionId, deltaSeconds: 5 } })
            updateTip(res.balance)
            if (res.exhausted) {
              player.pause()
              toast('阅读时长已用完，请先到「我的」领取')
            }
          } catch (e) { /* ignore heartbeat error */ }
        }, 5000)
      }
    }
    async function endSession() {
      if (!sessionId) return
      const sid = sessionId
      sessionId = null
      if (timer) { clearInterval(timer); timer = null }
      try {
        const res = await api('/time/session/end', { method: 'POST', body: { sessionId: sid } })
        if (video.access && video.access.timeRequired) updateTip(res.balance)
      } catch (e) { /* ignore */ }
    }
    function saveProgress() {
      if (!player.duration || !isFinite(player.duration)) return
      const progress = Math.floor(player.currentTime || 0)
      if (progress <= 0) return
      api('/learning/record', { method: 'POST', body: { videoId: video.id, progress: progress, duration: Math.floor(player.duration) } }).catch(function () {})
    }
    player.addEventListener('play', async function () {
      try {
        await startSession()
        if (video.access && video.access.timeRequired) {
          const next = await api('/time/session/heartbeat', { method: 'POST', body: { sessionId: sessionId, deltaSeconds: 1 } }).catch(function () { return null })
          if (next && next.exhausted) {
            player.pause()
            toast('阅读时长已用完，请先到「我的」领取')
          }
        }
      } catch (err) {
        player.pause()
        toast(err.message || '无法开始播放')
      }
    })
    player.addEventListener('pause', function () {
      endSession()
      saveProgress()
    })
    player.addEventListener('ended', function () {
      ended = true
      endSession()
      saveProgress()
    })
    player.addEventListener('timeupdate', function () {
      if (player.currentTime - lastSave > 15) {
        lastSave = player.currentTime
        saveProgress()
      }
    })
    window.addEventListener('beforeunload', function () {
      if (sessionId) {
        try { navigator.sendBeacon(API + '/time/session/end', new Blob([JSON.stringify({ sessionId: sessionId })], { type: 'application/json' })) } catch (e) { /* ignore */ }
      }
    }, { once: true })
  }

  // ---------- Classes ----------
  async function renderClasses() {
    loadingPage('classes')
    const user = state.user
    const role = Number(user.role)
    const view = viewRole()
    let classes = await api('/classes')
    if (view === 'student' && role !== 1) {
      classes = classes.filter(function (c) { return Number(c.teacherId) === Number(user.id) })
    } else if (view === 'teacher' && role === 9) {
      classes = classes.filter(function (c) { return Number(c.teacherId) === Number(user.id) })
    }
    let joinBox = ''
    if (role === 1) {
      joinBox = '<div class="card card-pad"><h2 class="card-title">加入班级</h2><form id="join-class-form" class="row wrap"><input class="input" id="join-code" placeholder="输入 6 位班级邀请码" style="flex:1;min-width:180px;" required><button class="btn" type="submit">加入班级</button></form><div class="small muted mt-12">演示班级邀请码：DEMO01 ~ DEMO08；也可以向老师索取。</div></div>'
    }
    let createBox = ''
    if (view === 'teacher') {
      createBox = '<div class="card card-pad"><h2 class="card-title">创建班级</h2><form id="create-class-form">' +
        '<div class="grid grid-3"><div class="field"><label>班级名称</label><input class="input" id="class-name" required></div>' +
        '<div class="field"><label>年级</label><select class="input" id="class-grade">' + [1,2,3,4,5,6,7,8,9,10,11,12].map(function (g) { return '<option value="' + g + '"' + (Number(user.grade) === g ? ' selected' : '') + '>' + g + '年级</option>' }).join('') + '</select></div>' +
        '<div class="field"><label>学科</label><select class="input" id="class-subject"><option value="">不限</option></select></div></div>' +
        '<div class="grid grid-2"><div class="field"><label>班级简介</label><input class="input" id="class-intro"></div><div class="field"><label>公告</label><input class="input" id="class-notice"></div></div>' +
        '<button class="btn" type="submit">创建班级</button></form></div>'
    }
    const content = '' +
      '<div class="page-head"><div><h1>班级</h1><p>' + (view === 'student' ? (role === 1 ? '加入班级并查看班级作业' : '我的班级') : view === 'teacher' ? '管理你的班级' : '平台全部班级') + '</p></div></div>' +
      (joinBox ? '<div class="mb-18">' + joinBox + '</div>' : '') +
      (createBox ? '<div class="mb-18">' + createBox + '</div>' : '') +
      (classes.length ? '<div class="grid grid-2">' + classes.map(function (c) {
        return '<a class="card card-pad" href="#/class/' + c.id + '">' +
          '<div class="row-between"><div class="row"><div class="list-icon" style="background:linear-gradient(135deg,#0ea5e9,#06b6d4);">班</div><div><h3 style="margin:0 0 4px;font-size:17px;">' + esc(c.name) + '</h3><div class="small muted">' + esc(c.teacherName || '') + ' · ' + esc(c.subjectName || '') + '</div></div></div><span class="badge ' + (Number(c.status) === 1 ? 'green' : 'gray') + '">' + (Number(c.status) === 1 ? '进行中' : '已归档') + '</span></div>' +
          '<div class="small muted mt-12">' + (c.memberCount || 0) + ' 名成员 · ' + (c.homeworkCount || 0) + ' 份作业</div>' +
        '</a>'
      }).join('') + '</div>' : '<div class="card empty">暂无班级</div>')
    setPage('classes', content)
    const joinForm = document.getElementById('join-class-form')
    if (joinForm) joinForm.addEventListener('submit', async function (e) {
      e.preventDefault()
      const code = document.getElementById('join-code').value.trim()
      try {
        const res = await api('/classes/join', { method: 'POST', body: { inviteCode: code } })
        toast(res.alreadyJoined ? '已在该班级中' : '加入成功')
        renderClasses()
      } catch (err) { toast(err.message) }
    })
    const createForm = document.getElementById('create-class-form')
    if (createForm) {
      const gradeSel = document.getElementById('class-grade')
      const subjectSel = document.getElementById('class-subject')
      async function loadSubjects() {
        try {
          const list = await api('/grades/' + gradeSel.value + '/subjects')
          subjectSel.innerHTML = '<option value="">不限</option>' + list.map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + '</option>' }).join('')
        } catch (e) { /* ignore */ }
      }
      gradeSel.addEventListener('change', loadSubjects)
      loadSubjects()
      createForm.addEventListener('submit', async function (e) {
        e.preventDefault()
        try {
          const res = await api('/classes', { method: 'POST', body: {
            name: document.getElementById('class-name').value.trim(),
            grade: Number(gradeSel.value),
            subjectId: subjectSel.value ? Number(subjectSel.value) : null,
            intro: document.getElementById('class-intro').value.trim(),
            notice: document.getElementById('class-notice').value.trim()
          } })
          toast('创建成功，邀请码：' + res.inviteCode)
          renderClasses()
        } catch (err) { toast(err.message) }
      })
    }
  }

  async function renderClass(id) {
    loadingPage('classes')
    const cls = await api('/classes/' + id)
    const results = await Promise.all([
      api('/classes/' + id + '/members'),
      api('/homework?page=1&pageSize=50&classId=' + id)
    ])
    const members = results[0] || []
    const homework = (results[1] && results[1].list) || []
    const content = '' +
      '<div class="row small muted" style="margin-bottom:14px;"><a href="#/classes">班级</a><span>/</span><span>' + esc(cls.name) + '</span></div>' +
      '<div class="card card-pad">' +
        '<div class="row-between wrap"><div><h1 style="margin:0 0 6px;font-size:24px;">' + esc(cls.name) + '</h1><div class="muted">' + esc(cls.teacherName || '') + ' · ' + esc(cls.subjectName || '') + ' · ' + (cls.grade || '') + '年级</div></div><span class="badge ' + (Number(cls.status) === 1 ? 'green' : 'gray') + '">' + (Number(cls.status) === 1 ? '进行中' : '已归档') + '</span></div>' +
        (cls.notice ? '<div class="alert blue mt-18">公告：' + esc(cls.notice) + '</div>' : '') +
        (cls.intro ? '<p class="muted mt-12" style="line-height:1.8;">' + esc(cls.intro) + '</p>' : '') +
        '<div class="row wrap mt-12"><span class="badge gray">成员 ' + (cls.memberCount || members.length || 0) + '</span><span class="badge gray">作业 ' + homework.length + '</span></div>' +
      '</div>' +
      '<div class="page-head mt-24"><div><h1 style="font-size:22px;">班级作业</h1></div></div>' +
      (homework.length ? '<div class="list">' + homework.map(function (h) {
        return '<a class="list-item" href="#/homework-detail/' + h.id + '"><div class="list-icon" style="background:linear-gradient(135deg,#f59e0b,#f97316);">作</div><div class="list-main"><b>' + esc(h.title) + '</b><span>' + esc(formatDate(h.deadline) || '无截止时间') + '</span></div>' + homeworkBadge(h) + '</a>'
      }).join('') + '</div>' : '<div class="card empty">暂无作业</div>') +
      '<div class="page-head mt-24"><div><h1 style="font-size:22px;">班级成员（' + members.length + '）</h1></div></div>' +
      (members.length ? '<div class="grid grid-3">' + members.map(function (m) {
        return '<div class="card card-pad row"><div class="avatar">' + esc(initial(m.nickname)) + '</div><div style="margin-left:12px;"><b>' + esc(m.nickname || '用户') + '</b><div class="small muted">' + (Number(m.role) === 2 ? '老师' : '学生') + '</div></div></div>'
      }).join('') + '</div>' : '<div class="card empty">暂无成员</div>')
    setPage('classes', content)
  }

  // ---------- Homework ----------
  function homeworkBadge(h) {
    if (h.myStatus === 1) return '<span class="badge green">已批改' + (h.myScore != null ? ' ' + h.myScore + '分' : '') + '</span>'
    if (h.myStatus === 0) return '<span class="badge orange">已提交</span>'
    if (Number(h.status) === 2) return '<span class="badge gray">已关闭</span>'
    if (h.pendingCount != null) return '<span class="badge orange">待批改 ' + h.pendingCount + '</span>'
    return '<span class="badge gray">待提交</span>'
  }
  async function renderHomework() {
    loadingPage('homework')
    const user = state.user
    const role = Number(user.role)
    const view = viewRole()
    const results = await Promise.all([
      api('/homework?page=1&pageSize=50'),
      (role === 2 || (role === 9 && view === 'teacher')) ? api('/classes') : Promise.resolve([])
    ])
    let list = (results[0] && results[0].list) || []
    let classes = results[1] || []
    if (view === 'teacher' && role === 9) {
      list = list.filter(function (h) { return Number(h.teacherId) === Number(user.id) })
      classes = classes.filter(function (c) { return Number(c.teacherId) === Number(user.id) })
    }
    let createBox = ''
    if (view === 'teacher') {
      createBox = '<div class="card card-pad mb-18"><h2 class="card-title">布置作业</h2><form id="create-homework-form">' +
        '<div class="grid grid-3"><div class="field"><label>班级</label><select class="input" id="hw-class">' + classes.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>' }).join('') + '</select></div>' +
        '<div class="field"><label>标题</label><input class="input" id="hw-title" required></div>' +
        '<div class="field"><label>截止时间</label><input class="input" id="hw-deadline" type="datetime-local"></div></div>' +
        '<div class="field"><label>作业要求</label><textarea class="input" id="hw-content" required></textarea></div>' +
        '<button class="btn" type="submit">发布作业</button></form></div>'
    }
    const content = '' +
      '<div class="page-head"><div><h1>作业</h1><p>' + (view === 'student' ? '查看并提交班级作业' : view === 'teacher' ? '布置作业、查看提交并批改' : '平台全部作业') + '</p></div></div>' +
      createBox +
      (list.length ? '<div class="list">' + list.map(function (h) {
        return '<a class="list-item" href="#/homework-detail/' + h.id + '"><div class="list-icon" style="background:linear-gradient(135deg,#f59e0b,#f97316);">作</div><div class="list-main"><b>' + esc(h.title) + '</b><span>' + esc(h.className || '') + ' · ' + esc(h.teacherName || '') + ' · 截止 ' + esc(formatDate(h.deadline) || '不限') + '</span></div>' + homeworkBadge(h) + '</a>'
      }).join('') + '</div>' : '<div class="card empty">暂无作业</div>')
    setPage('homework', content)
    const form = document.getElementById('create-homework-form')
    if (form) form.addEventListener('submit', async function (e) {
      e.preventDefault()
      const classId = Number(document.getElementById('hw-class').value)
      if (!classId) { toast('请选择班级'); return }
      try {
        await api('/homework', { method: 'POST', body: {
          classId: classId,
          title: document.getElementById('hw-title').value.trim(),
          content: document.getElementById('hw-content').value.trim(),
          deadline: document.getElementById('hw-deadline').value || null,
          status: 1
        } })
        toast('作业已发布')
        renderHomework()
      } catch (err) { toast(err.message) }
    })
  }

  async function renderHomeworkDetail(id) {
    loadingPage('homework')
    const hw = await api('/homework/' + id)
    const baseRoleNum = Number(state.user.role)
    const view = viewRole()
    let manageBox = ''
    let studentBox = ''
    if (view === 'teacher') {
      let subs = []
      try {
        const data = await api('/homework/' + id + '/submissions?page=1&pageSize=100')
        subs = (data && data.list) || []
      } catch (e) { subs = [] }
      manageBox = '<div class="page-head mt-24"><div><h1 style="font-size:22px;">学生提交（' + subs.length + '）</h1><p>已提交 ' + (hw.submittedCount || 0) + ' · 待批改 ' + (hw.pendingCount || 0) + ' / 共 ' + (hw.totalCount || 0) + '</p></div></div>' +
        (subs.length ? subs.map(function (s) {
          return '<div class="submit-card">' +
            '<div class="row-between wrap"><div class="row"><div class="avatar">' + esc(initial(s.studentName)) + '</div><div style="margin-left:10px;"><b>' + esc(s.studentName || '学生') + '</b><div class="small muted">' + esc(formatDate(s.submittedAt)) + '</div></div></div>' + (Number(s.status) === 1 ? '<span class="badge green">已批改 ' + (s.score != null ? s.score + '分' : '') + '</span>' : '<span class="badge orange">待批改</span>') + '</div>' +
            '<div style="margin:14px 0;white-space:pre-wrap;line-height:1.8;">' + esc(s.content || '（无文字内容）') + '</div>' +
            (s.comment ? '<div class="alert green">评语：' + esc(s.comment) + '</div>' : '') +
            '<form class="grade-form row wrap mt-12" data-sid="' + s.id + '">' +
              '<input class="input" name="score" type="number" min="0" max="100" step="0.5" placeholder="分数 0-100" value="' + (s.score != null ? s.score : '') + '" style="width:140px;" required>' +
              '<input class="input" name="comment" placeholder="评语" value="' + esc(s.comment || '') + '" style="flex:1;min-width:180px;">' +
              '<button class="btn btn-sm" type="submit">保存批改</button>' +
            '</form>' +
          '</div>'
        }).join('') : '<div class="card empty">还没有学生提交</div>')
    } else if (baseRoleNum === 1) {
      const sub = hw.mySubmission
      if (sub) {
        studentBox = '<div class="card card-pad mt-24"><h2 class="card-title">我的提交</h2>' +
          '<div class="small muted">提交时间：' + esc(formatDate(sub.submittedAt)) + '</div>' +
          '<div style="margin:12px 0;white-space:pre-wrap;line-height:1.8;">' + esc(sub.content || '') + '</div>' +
          (Number(sub.status) === 1 ? '<div class="alert green">老师已批改：' + (sub.score != null ? sub.score + ' 分' : '') + (sub.comment ? ' · ' + esc(sub.comment) : '') + '</div>' : '<div class="alert">已提交，等待老师批改</div>') +
        '</div>'
        if (Number(sub.status) !== 1 && Number(hw.status) === 1 && !hw.deadlinePassed) {
          studentBox += renderSubmitForm('重新提交')
        }
      } else if (Number(hw.status) === 1 && !hw.deadlinePassed) {
        studentBox = '<div class="card card-pad mt-24"><h2 class="card-title">提交作业</h2>' + renderSubmitForm('提交作业', true) + '</div>'
      } else {
        studentBox = '<div class="card empty mt-24">该作业已关闭或已截止</div>'
      }
    } else if (view === 'admin') {
      manageBox = '<div class="card card-pad mt-24"><div class="small muted">管理员视角：可查看全部作业详情；批改与提交请切换到学习模式或老师模式（仅自己创建的作业可批改）。</div></div>'
    }
    const content = '' +
      '<div class="row small muted" style="margin-bottom:14px;"><a href="#/homework">作业</a><span>/</span><span>' + esc(hw.title) + '</span></div>' +
      '<div class="card card-pad">' +
        '<div class="row-between wrap"><div><h1 style="margin:0 0 6px;font-size:24px;">' + esc(hw.title) + '</h1><div class="muted">' + esc(hw.className || '') + ' · ' + esc(hw.subjectName || '') + ' · ' + esc(hw.teacherName || '') + '</div></div><span class="badge ' + (Number(hw.status) === 1 ? 'green' : 'gray') + '">' + (Number(hw.status) === 1 ? '进行中' : '已关闭') + '</span></div>' +
        '<div class="small muted mt-12">截止时间：' + esc(formatDate(hw.deadline) || '不限') + '</div>' +
        '<div style="margin-top:18px;white-space:pre-wrap;line-height:1.8;">' + esc(hw.content || '') + '</div>' +
      '</div>' + manageBox + studentBox
    setPage('homework', content)
    app.querySelectorAll('.grade-form').forEach(function (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault()
        const sid = form.getAttribute('data-sid')
        const score = Number(form.querySelector('[name=score]').value)
        const comment = form.querySelector('[name=comment]').value.trim()
        try {
          await api('/homework/submissions/' + sid + '/grade', { method: 'POST', body: { score: score, comment: comment } })
          toast('批改已保存')
          renderHomeworkDetail(id)
        } catch (err) { toast(err.message) }
      })
    })
    const submitForm = document.getElementById('submit-homework-form')
    if (submitForm) submitForm.addEventListener('submit', async function (e) {
      e.preventDefault()
      const content = document.getElementById('submit-content').value.trim()
      if (!content) { toast('请填写作业内容'); return }
      try {
        await api('/homework/' + id + '/submit', { method: 'POST', body: { content: content } })
        toast('提交成功')
        renderHomeworkDetail(id)
      } catch (err) { toast(err.message) }
    })
  }
  function renderSubmitForm(buttonText) {
    return '<form id="submit-homework-form"><div class="field"><label>作业内容</label><textarea class="input" id="submit-content" placeholder="请输入文字答案（图片上传可后续在小程序端完成）" required></textarea></div><button class="btn" type="submit">' + esc(buttonText) + '</button></form>'
  }

  // ---------- Me ----------
  async function renderMe() {
    loadingPage('me')
    const user = state.user
    const results = await Promise.all([
      api('/time/account'),
      api('/time/tasks'),
      api('/learning/history?page=1&pageSize=6')
    ])
    const account = results[0] || { balanceSeconds: 0 }
    const tasks = results[1] || []
    const history = (results[2] && results[2].list) || []
    const view = viewRole()
    const opts = modeOptions()
    const curMode = getViewMode()
    const modeHtml = opts.length > 1
      ? '<div class="mode-switch">' + opts.map(function (o) {
          return '<button type="button" class="mode-item' + (curMode === o.key ? ' active' : '') + '" data-mode="' + esc(o.key) + '"><b>' + esc(o.name) + '</b>' + (curMode === o.key ? '<span>当前</span>' : '<span class="muted">点击切换</span>') + '</button>'
        }).join('') + '</div>'
      : ''
    const content = modeHtml +
      '<div class="card card-pad">' +
        '<div class="row wrap"><div class="avatar" style="width:64px;height:64px;font-size:24px;">' + esc(initial(user.nickname)) + '</div>' +
          '<div style="margin-left:16px;"><h1 style="margin:0 0 4px;font-size:24px;">' + esc(user.nickname || '用户') + '</h1><div class="row wrap"><span class="role-badge ' + roleClass(user) + '">' + esc(roleText(user)) + '</span>' + (user.grade ? '<span class="badge gray">' + user.grade + '年级</span>' : '') + '</div></div>' +
          '<div class="spacer"></div>' +
          (view === 'teacher' ? '<a class="btn btn-light btn-sm" href="/upload/" target="_blank">电脑上传视频</a>' : '') +
          (baseRole() === 9 && view === 'admin' ? '<a class="btn btn-light btn-sm" href="#/admin">管理后台</a>' : '') +
        '</div>' +
        '<hr style="border:0;border-top:1px solid var(--line);margin:20px 0;">' +
        '<div class="grid grid-3">' +
          '<div class="card card-pad" style="box-shadow:none;background:#f8fbff;"><div class="small muted">阅读时长余额</div><div style="font-size:26px;font-weight:800;margin-top:4px;">' + formatSeconds(account.balanceSeconds) + '</div></div>' +
          '<div class="card card-pad" style="box-shadow:none;background:#f8fbff;"><div class="small muted">账号 ID</div><div style="font-size:26px;font-weight:800;margin-top:4px;">' + user.id + '</div></div>' +
          '<div class="card card-pad" style="box-shadow:none;background:#f8fbff;"><div class="small muted">学习记录</div><div style="font-size:26px;font-weight:800;margin-top:4px;">' + (results[2] && results[2].total || history.length) + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="page-head mt-24"><div><h1 style="font-size:22px;">阅读时长任务</h1><p>领取时长后可用于观看 VIP 视频</p></div></div>' +
      (tasks.length ? '<div class="grid grid-3">' + tasks.map(function (t) {
        const canClaim = Number(t.left) > 0
        return '<div class="card card-pad"><div class="row-between"><div><b>' + esc(t.title) + '</b><div class="small muted">' + esc(t.description || '') + '</div></div><span class="badge orange">+' + Math.round(Number(t.rewardSeconds) / 60) + ' 分钟</span></div><div class="small muted mt-12">今日已完成 ' + t.doneToday + ' / ' + t.dailyLimit + '</div><button class="btn btn-sm mt-12" type="button" data-claim="' + t.id + '"' + (canClaim ? '' : ' disabled') + '>' + (canClaim ? '领取' : '今日已完成') + '</button></div>'
      }).join('') + '</div>' : '<div class="card empty">暂无时长任务</div>') +
      '<div class="page-head mt-24"><div><h1 style="font-size:22px;">最近学习</h1></div></div>' +
      (history.length ? '<div class="list">' + history.map(function (h) {
        return '<a class="list-item" href="#/video/' + h.videoId + '"><div class="list-icon" style="background:linear-gradient(135deg,#2563eb,#06b6d4);">播</div><div class="list-main"><b>' + esc(h.title) + '</b><span>' + esc(h.courseTitle || '') + ' · 已看 ' + (h.percent || 0) + '%</span></div><span class="badge gray">' + (h.finished ? '已完成' : '学习中') + '</span></a>'
      }).join('') + '</div>' : '<div class="card empty">暂无学习记录</div>')
    setPage('me', content)
    app.querySelectorAll('[data-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const mode = btn.getAttribute('data-mode')
        if (!setViewMode(mode)) return
        toast('已切换模式')
        renderMe()
      })
    })
    app.querySelectorAll('[data-claim]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        btn.disabled = true
        try {
          const res = await api('/time/tasks/' + btn.getAttribute('data-claim') + '/claim', { method: 'POST', body: {} })
          toast('领取成功，+' + Math.round(res.rewardSeconds / 60) + ' 分钟')
          renderMe()
        } catch (err) { btn.disabled = false; toast(err.message) }
      })
    })
  }

  // ---------- Admin ----------
  async function renderAdmin() {
    if (Number(state.user.role) !== 9 || viewRole() !== 'admin') { location.hash = '#/home'; return }
    loadingPage('admin')
    const results = await Promise.all([
      api('/admin/stats'),
      api('/admin/features'),
      api('/admin/teachers?page=1&pageSize=50')
    ])
    const stats = results[0] || {}
    const flags = results[1] || []
    const showFeatureSwitch = false // 暂时隐藏管理后台的功能开关区
    const teachers = (results[2] && results[2].list) || []
    const flagCards = flags.map(function (f) {
      return '<div class="card card-pad"><div class="row-between"><div><b>' + esc(f.name) + '</b><div class="small muted">' + esc(f.description || '') + '</div></div><button class="switch ' + (f.enabled ? 'on' : '') + '" type="button" data-feature="' + esc(f.key) + '" data-enabled="' + (f.enabled ? '1' : '0') + '"></button></div><div class="small muted mt-12">' + (f.key === 'payment_enabled' ? (f.enabled ? '入口已显示' : '入口已隐藏') : (f.enabled ? '全局开启' : '仅白名单可用')) + '</div></div>'
    }).join('')
    const teacherRows = teachers.map(function (t) {
      const status = Number(t.auditStatus)
      return '<div class="list-item"><div class="avatar">' + esc(initial(t.nickname)) + '</div><div class="list-main"><b>' + esc(t.nickname || '老师') + ' <span class="small muted">' + esc(t.realName || '') + '</span></b><span>ID ' + t.id + ' · ' + esc(t.subjectName || '') + ' · ' + (status === 2 ? '已通过' : status === 3 ? '已驳回' : '待审核') + '</span></div>' +
        (status === 1 ? '<button class="btn btn-sm" data-audit="' + t.id + '" data-status="2">通过</button><button class="btn btn-sm btn-danger" data-audit="' + t.id + '" data-status="3">驳回</button>' : '<span class="badge ' + (status === 2 ? 'green' : 'red') + '">' + (status === 2 ? '已通过' : '已驳回') + '</span>') +
      '</div>'
    }).join('')
    const content = '' +
      '<div class="page-head"><div><h1>管理后台</h1><p>平台数据、功能开关和老师审核</p></div></div>' +
      '<div class="grid grid-4">' +
        '<div class="card card-pad"><div class="small muted">用户</div><div style="font-size:28px;font-weight:800;">' + (stats.userCount || 0) + '</div></div>' +
        '<div class="card card-pad"><div class="small muted">入驻老师</div><div style="font-size:28px;font-weight:800;">' + (stats.teacherCount || 0) + '</div></div>' +
        '<div class="card card-pad"><div class="small muted">待审核老师</div><div style="font-size:28px;font-weight:800;color:#b45309;">' + (stats.pendingTeacher || 0) + '</div></div>' +
        '<div class="card card-pad"><div class="small muted">课程 / 视频</div><div style="font-size:28px;font-weight:800;">' + (stats.videoCount || 0) + '</div></div>' +
      '</div>' +
      (showFeatureSwitch ? '<div class="page-head mt-24"><div><h1 style="font-size:22px;">功能开关</h1><p>关闭「VIP/购买入口」后，网页和小程序都隐藏 VIP/增购入口</p></div></div>' +
      '<div class="grid grid-3">' + flagCards + '</div>' : '') +
      '<div class="page-head mt-24"><div><h1 style="font-size:22px;">老师审核（' + teachers.length + '）</h1></div></div>' +
      (teacherRows ? '<div class="list">' + teacherRows + '</div>' : '<div class="card empty">暂无老师</div>')
    setPage('admin', content)
    app.querySelectorAll('[data-feature]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const key = btn.getAttribute('data-feature')
        const enabled = btn.getAttribute('data-enabled') !== '1'
        btn.disabled = true
        try {
          await api('/admin/features/' + key, { method: 'PUT', body: { enabled: enabled } })
          state.features[key] = enabled
          toast(enabled ? '已开启' : '已关闭')
          renderAdmin()
        } catch (err) { btn.disabled = false; toast(err.message) }
      })
    })
    app.querySelectorAll('[data-audit]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const id = btn.getAttribute('data-audit')
        const status = Number(btn.getAttribute('data-status'))
        let remark = ''
        if (status === 3) {
          const input = promptValue('驳回原因', '请输入驳回原因', '')
          if (input === null) return
          remark = input.trim()
        }
        try {
          await api('/admin/teachers/' + id + '/audit', { method: 'POST', body: { status: status, remark: remark } })
          toast(status === 2 ? '已通过' : '已驳回')
          renderAdmin()
        } catch (err) { toast(err.message) }
      })
    })
  }

  // ---------- Boot ----------
  let booted = false
  function boot() {
    if (booted) return
    booted = true
    if (!location.hash) {
      try { history.replaceState(null, '', state.token ? '#/home' : '#/login') } catch (e) { location.hash = state.token ? '#/home' : '#/login' }
    }
    render()
  }
  window.addEventListener('hashchange', function () { render() })
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else {
    boot()
  }
})()
