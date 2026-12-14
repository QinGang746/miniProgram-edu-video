const api = require('./api')

function pad(n) { return n < 10 ? `0${n}` : `${n}` }

function formatDuration(seconds) {
  const total = Math.max(0, Number(seconds) || 0)
  const m = Math.floor(total / 60)
  const s = Math.floor(total % 60)
  return `${pad(m)}:${pad(s)}`
}

function formatDeadline(value) {
  if (!value) return ''
  const text = String(value).replace('T', ' ')
  return `${text.slice(5, 16)} 截止`
}

function dateOnly(value) {
  return value ? String(value).slice(0, 10) : ''
}

function num(value) { return Number(value) || 0 }
function firstChar(value) { return String(value || '').slice(0, 1) }

function replaceArray(target, list) {
  target.splice(0, target.length)
  ;(list || []).forEach(item => target.push(item))
}

function subjectMeta(subjectId, subjectCode, subjectsById, subjectsByCode) {
  if (subjectCode && subjectsByCode[subjectCode]) return subjectsByCode[subjectCode]
  return subjectsById[subjectId] || { code: 'other', name: '', icon: 'cuIcon-apps' }
}

function mapUser(apiUser, role, teacherGrades, subjectsById, subjectsByCode, gradeById, oldBase) {
  const subject = subjectsById[apiUser.subjectId] || {}
  const roleKey = num(apiUser.role) === 9 ? 'admin' : num(apiUser.role) === 2 ? 'teacher' : 'student'
  const grade = apiUser.grade == null ? null : num(apiUser.grade)
  const gradeName = grade && gradeById[grade] ? gradeById[grade].name : ''
  const base = oldBase || {}
  return Object.assign({}, base, {
    id: num(apiUser.id),
    role: num(apiUser.role),
    roleKey,
    roleName: role === 'teacherPending' ? '老师（审核中）' : (roleKey === 'admin' ? '管理员' : roleKey === 'teacher' ? '老师' : '学生'),
    nickname: apiUser.nickname || '',
    avatar: apiUser.avatar || '',
    shortName: firstChar(apiUser.nickname) || (roleKey === 'admin' ? '管' : roleKey === 'teacher' ? '师' : '学'),
    avatarColor: base.avatarColor || (roleKey === 'admin' ? '#6739b6' : roleKey === 'teacher' ? '#f37b1d' : '#0081ff'),
    bio: apiUser.bio || (gradeName ? `${gradeName} · 学生` : ''),
    grade,
    gradeName,
    realName: apiUser.realName || '',
    subjectId: apiUser.subjectId == null ? null : num(apiUser.subjectId),
    subjectName: subject.name || base.subjectName || '',
    grades: teacherGrades || base.grades || [],
    gradeNames: (teacherGrades || base.grades || []).map(g => gradeById[g] ? gradeById[g].name : '').filter(Boolean).join('、'),
    auditStatus: num(apiUser.auditStatus),
    auditRemark: apiUser.auditRemark || '',
    vipExpireAt: apiUser.vipExpireAt || '',
    profileCompleted: !!apiUser.profileCompleted,
    status: num(apiUser.status || 1),
    stats: base.stats || {}
  })
}

async function safe(path, fallback, options) {
  try { return await api.request(path, options) } catch (err) { return fallback }
}

async function loadGradeSubjects(gradeList) {
  const result = {}
  await Promise.all(gradeList.map(async item => {
    const subjects = await safe(`/grades/${item.grade}/subjects`, [], {})
    result[item.grade] = subjects.map(s => s.code)
  }))
  return result
}

function mapClass(c, role, subjectsById, members) {
  const subject = subjectsById[c.subjectId] || {}
  return {
    id: num(c.id),
    name: c.name,
    shortName: firstChar(c.name),
    teacherId: num(c.teacherId),
    teacherName: c.teacherName || '',
    teacherShort: firstChar(c.teacherName),
    subjectId: c.subjectId == null ? null : num(c.subjectId),
    subjectName: c.subjectName || subject.name || '',
    grade: num(c.grade),
    gradeName: c.gradeName || '',
    memberCount: num(c.memberCount),
    homeworkCount: num(c.homeworkCount),
    inviteCode: c.inviteCode || '',
    intro: c.intro || '',
    notice: c.notice || '',
    joined: role === 'student',
    status: num(c.status),
    coverClass: `cover-${subject.code || 'other'}`,
    icon: subject.icon || 'cuIcon-friend',
    createdAt: c.createdAt,
    members: members || []
  }
}

function mapMember(m) {
  return {
    id: num(m.id),
    name: m.nickname || '',
    shortName: firstChar(m.nickname),
    avatarColor: '#0081ff',
    joinedAt: m.joinedAt,
    role: 'student'
  }
}

function mapHomework(h, role, submissions) {
  const isTeacher = role !== 'student'
  const status = num(h.status)
  const submitted = num(h.submittedCount)
  const pending = num(h.pendingCount)
  let statusText
  let statusClass
  let studentStatus = 'pending'
  if (isTeacher) {
    if (status === 2) { statusText = '已结束'; statusClass = 'bg-gray' }
    else if (submitted === 0) { statusText = '已发布'; statusClass = 'bg-blue' }
    else if (pending > 0) { statusText = `待批改 ${pending}`; statusClass = 'bg-orange' }
    else { statusText = '已批改'; statusClass = 'bg-green' }
  } else if (h.myStatus === 1) { statusText = '已批改'; statusClass = 'bg-green'; studentStatus = 'graded' }
  else if (h.myStatus === 0) { statusText = '已提交'; statusClass = 'bg-orange'; studentStatus = 'submitted' }
  else if (status === 2) { statusText = '已结束'; statusClass = 'bg-gray'; studentStatus = 'closed' }
  else { statusText = '待提交'; statusClass = 'bg-blue' }

  const mySubmission = h.mySubmission || null
  const myImages = mySubmission && mySubmission.images ? mySubmission.images : []
  return {
    id: num(h.id),
    classId: num(h.classId),
    className: h.className || '',
    subjectName: h.subjectName || '',
    teacherName: h.teacherName || '',
    teacherId: num(h.teacherId),
    title: h.title,
    content: h.content || '',
    deadline: h.deadline || '',
    deadlineText: formatDeadline(h.deadline),
    status,
    teacherStatus: status === 2 ? 'closed' : status === 0 ? 'draft' : 'published',
    studentStatus,
    statusText,
    statusClass,
    attachments: (h.attachments || []).length,
    submittedCount: submitted,
    totalCount: num(h.totalCount) || num(h.memberCount),
    pendingGrade: pending,
    myContent: mySubmission ? mySubmission.content : (h.myContent || ''),
    myImages: myImages.length ? myImages : (h.myImages || []),
    score: h.myScore != null ? num(h.myScore) : (mySubmission && mySubmission.score != null ? num(mySubmission.score) : null),
    comment: mySubmission ? (mySubmission.comment || '') : (h.comment || ''),
    createdAt: h.createdAt,
    submissions: submissions || []
  }
}

function mapSubmission(s) {
  return {
    id: num(s.id),
    studentId: num(s.studentId),
    studentName: s.studentName || '',
    studentShort: firstChar(s.studentName),
    avatarColor: '#0081ff',
    content: s.content || '',
    images: s.images ? s.images.length : 0,
    imageList: s.images || [],
    score: s.score == null ? null : num(s.score),
    comment: s.comment || '',
    status: num(s.status),
    statusText: num(s.status) === 1 ? '已批改' : '待批改',
    submittedAt: s.submittedAt,
    gradedAt: s.gradedAt
  }
}

function mapVideo(v, subjectsById, subjectsByCode, historyMap) {
  const subject = subjectMeta(v.subjectId, v.subjectCode, subjectsById, subjectsByCode)
  const access = v.access || {}
  const history = historyMap[v.id] || null
  return {
    id: num(v.id),
    courseId: num(v.courseId),
    subjectCode: v.subjectCode || subject.code,
    subjectName: v.subjectName || subject.name,
    grade: num(v.grade),
    gradeName: v.gradeName || '',
    teacherId: num(v.teacherId),
    teacherName: v.teacherName || '',
    teacherShort: firstChar(v.teacherName),
    title: v.title,
    duration: num(v.duration),
    durationText: formatDuration(v.duration),
    views: num(v.viewCount),
    coverClass: `cover-${subject.code || 'other'}`,
    icon: subject.icon || 'cuIcon-video',
    accessType: num(v.accessType),
    accessText: v.accessText || access.accessText || '',
    accessClass: v.accessClass || access.accessClass || '',
    description: v.description || '',
    progress: history ? num(history.percent) : 0,
    status: num(v.status),
    uploadDate: dateOnly(v.createdAt),
    courseTitle: v.courseTitle || '',
    videoUrl: v.videoUrl || '',
    locked: access.locked === true,
    isOwner: access.owner === true
  }
}

function mapTeacherVideo(v, subjectsById) {
  const subject = subjectsById[v.subjectId] || {}
  const status = num(v.status)
  const statusMap = {
    0: { text: '草稿', cls: 'bg-gray' },
    1: { text: '已上架', cls: 'bg-green' },
    2: { text: '已下架', cls: 'bg-gray' }
  }
  const accessMap = {
    0: { text: '免费', cls: 'bg-green' },
    1: { text: 'VIP', cls: 'bg-orange' },
    2: { text: '系列', cls: 'bg-purple' },
    3: { text: '单买', cls: 'bg-blue' }
  }
  return {
    id: num(v.id),
    teacherId: num(v.teacherId),
    title: v.title,
    courseTitle: v.courseTitle || '',
    courseId: num(v.courseId),
    grade: num(v.grade),
    gradeName: v.gradeName || '',
    status,
    statusText: statusMap[status] ? statusMap[status].text : '',
    statusClass: statusMap[status] ? statusMap[status].cls : 'bg-gray',
    accessType: num(v.accessType),
    accessText: accessMap[num(v.accessType)] ? accessMap[num(v.accessType)].text : '',
    accessClass: accessMap[num(v.accessType)] ? accessMap[num(v.accessType)].cls : 'bg-green',
    views: num(v.viewCount),
    durationText: formatDuration(v.duration),
    coverClass: `cover-${subject.code || 'other'}`,
    icon: subject.icon || 'cuIcon-video',
    uploadDate: dateOnly(v.createdAt),
    videoUrl: v.videoUrl || ''
  }
}

async function hydrate(app) {
  const mock = app.globalData.mock
  const role = app.globalData.role
  const apiUser = app.globalData.remoteUser || null
  if (!apiUser) return false

  const [subjects, grades, banners, courses, videos, products, entitlements, timeAccount, timeTasks, timeLedger, planData, historyData, aiConfig] = await Promise.all([
    safe('/subjects', []),
    safe('/grades', []),
    safe('/banners', []),
    safe('/courses', []),
    safe('/videos?limit=100', []),
    safe('/products', []),
    safe('/entitlements', []),
    safe('/time/account', null),
    safe('/time/tasks', []),
    safe('/time/ledger?pageSize=30', { list: [] }),
    safe('/study-plan', null),
    safe('/learning/history?pageSize=50', { list: [] }),
    safe('/ai/config', { features: [] })
  ])

  const gradeById = {}
  const gradeList = grades.map(g => {
    const item = { grade: num(g.grade), name: g.name, stage: g.stage || '' }
    gradeById[item.grade] = item
    return item
  })
  const subjectsById = {}
  const subjectsByCode = {}
  const subjectList = subjects.map(s => {
    const item = { id: num(s.id), code: s.code, name: s.name, icon: s.icon || 'cuIcon-apps', color: s.color || '' }
    subjectsById[item.id] = item
    subjectsByCode[item.code] = item
    return item
  })
  const gradeSubjects = Object.keys(gradeById).length ? await loadGradeSubjects(gradeList) : {}

  const historyList = (historyData && historyData.list) || []
  const historyMap = {}
  historyList.forEach(h => { historyMap[h.videoId] = h })
  const videoList = (videos || []).map(v => mapVideo(v, subjectsById, subjectsByCode, historyMap))

  const teacherCourses = role === 'teacher' ? await safe('/teacher/courses', []) : []
  const courseList = (courses || []).slice()
  teacherCourses.forEach(tc => {
    if (!courseList.some(c => c.id === tc.id)) courseList.push(tc)
  })
  const mappedCourses = courseList.map(c => {
    const subject = subjectsById[c.subjectId] || subjectsByCode[c.subjectCode] || {}
    return {
      id: num(c.id),
      subjectId: num(c.subjectId),
      subjectCode: subject.code || c.subjectCode || '',
      subjectName: c.subjectName || subject.name || '',
      grade: num(c.grade),
      gradeName: c.gradeName || (gradeById[c.grade] ? gradeById[c.grade].name : ''),
      title: c.title,
      intro: c.intro || '',
      teacherId: num(c.teacherId),
      teacherName: c.teacherName || '',
      teacherShort: firstChar(c.teacherName),
      videoCount: num(c.videoCount),
      coverClass: `cover-${subject.code || 'other'}`,
      icon: subject.icon || 'cuIcon-video',
      status: num(c.status)
    }
  })

  const classRows = await safe('/classes', [])
  const classMembers = {}
  const mappedClasses = []
  await Promise.all((classRows || []).map(async c => {
    let detail = null
    try { detail = await api.request(`/classes/${c.id}`) } catch (err) { detail = null }
    const membersData = await safe(`/classes/${c.id}/members?pageSize=50`, { list: [] })
    const members = (membersData.list || []).map(mapMember)
    classMembers[c.id] = members
    mappedClasses.push(mapClass(detail || c, role, subjectsById, members))
  }))
  mappedClasses.sort((a, b) => b.id - a.id)

  const homeworkPage = role === 'admin' ? { list: [] } : await safe('/homework?pageSize=50', { list: [] })
  const homeworkList = []
  const submissionsMap = {}
  for (const h of (homeworkPage.list || [])) {
    let enriched = h
    let submissions = []
    if (role === 'student') {
      const detail = await safe(`/homework/${h.id}`, null)
      if (detail) enriched = Object.assign({}, h, { mySubmission: detail.mySubmission, myStatus: detail.myStatus })
    } else if (role === 'teacher') {
      const sub = await safe(`/homework/${h.id}/submissions?pageSize=50`, { list: [] })
      submissions = (sub.list || []).map(mapSubmission)
      submissionsMap[h.id] = submissions
    }
    homeworkList.push(mapHomework(enriched, role, submissions))
  }
  homeworkList.sort((a, b) => b.id - a.id)

  let teacherVideos = []
  if (role === 'teacher') {
    const list = await safe('/teacher/videos', [])
    teacherVideos = (list || []).map(v => mapTeacherVideo(v, subjectsById))
  }

  let pendingTeachers = []
  let adminStats = mock.stats.admin
  if (role === 'admin') {
    const teacherPage = await safe('/admin/teachers?pageSize=50', { list: [] })
    pendingTeachers = (teacherPage.list || []).map(t => ({
      id: num(t.id),
      name: t.nickname,
      shortName: firstChar(t.nickname),
      avatarColor: '#f37b1d',
      subjectName: t.subjectName || '',
      grades: t.teacherGrades || [],
      gradeNames: (t.teacherGrades || []).map(g => gradeById[g] ? gradeById[g].name : '').filter(Boolean).join('、'),
      phone: '',
      appliedAt: dateOnly(t.createdAt),
      status: num(t.auditStatus),
      statusText: num(t.auditStatus) === 1 ? '待审核' : num(t.auditStatus) === 2 ? '已通过' : '已驳回',
      statusClass: num(t.auditStatus) === 1 ? 'bg-orange' : num(t.auditStatus) === 2 ? 'bg-green' : 'bg-gray',
      remark: t.auditRemark || ''
    }))
    adminStats = await safe('/admin/stats', adminStats)
  }

  let featureFlags
  let featureWhitelist = []
  if (role === 'admin') {
    featureFlags = await safe('/admin/features', [])
    featureWhitelist = []
    await Promise.all(featureFlags.map(async f => {
      const detail = await safe(`/admin/features/${f.key}`, null)
      const w = { featureKey: f.key, userIds: [], roles: [], grades: [], status: 1 }
      if (detail) {
        (detail.whitelist || []).forEach(item => {
          if (item.scopeType === 1) w.userIds.push(num(item.scopeValue))
          if (item.scopeType === 2) w.roles.push(num(item.scopeValue))
          if (item.scopeType === 3) w.grades.push(num(item.scopeValue))
        })
      }
      featureWhitelist.push(w)
    }))
  } else {
    featureFlags = (aiConfig.features || []).map(f => ({
      key: f.key,
      name: f.name,
      enabled: f.available ? 1 : 0,
      desc: f.description || '',
      updatedAt: ''
    }))
  }

  const studentStats = {
    studyHours: Math.round(historyList.reduce((sum, h) => sum + num(h.progress), 0) / 360) / 10,
    finishedVideos: historyList.filter(h => h.finished).length,
    classCount: mappedClasses.length
  }
  const teacherStats = role === 'teacher'
    ? await safe('/teacher/stats', { videoCount: 0, onlineVideoCount: 0, classCount: 0, homeworkCount: 0, pendingGrade: 0, studentCount: 0 })
    : mock.stats.teacher

  const account = timeAccount || { balanceSeconds: 0, totalEarned: 0, totalConsumed: 0 }
  const tasks = (timeTasks || []).map(t => ({
    id: num(t.id),
    type: t.type,
    title: t.title,
    desc: t.description || '',
    rewardSeconds: num(t.rewardSeconds),
    dailyLimit: num(t.dailyLimit),
    completedToday: num(t.doneToday),
    icon: t.type === 'read' ? 'cuIcon-read' : t.type === 'video' ? 'cuIcon-playfill' : 'cuIcon-video',
    color: t.type === 'read' ? 'linear-gradient(135deg,#4facfe,#0081ff)' : 'linear-gradient(135deg,#f6d365,#f39c12)',
    button: t.left > 0 ? '去完成' : '已完成'
  }))

  const plan = planData && planData.plan ? Object.assign({}, planData.plan, {
    gradeName: gradeById[planData.plan.grade] ? gradeById[planData.plan.grade].name : '',
    currentScore: planData.progress ? num(planData.progress.currentScore) : 0,
    weeklyMinutes: planData.progress ? num(planData.progress.weeklyMinutes) : 0,
    weeklyVideosDone: planData.progress ? num(planData.progress.weeklyVideosDone) : 0
  }) : null

  replaceArray(mock.grades, gradeList)
  replaceArray(mock.subjects, subjectList)
  Object.keys(mock.gradeSubjects).forEach(key => delete mock.gradeSubjects[key])
  Object.assign(mock.gradeSubjects, gradeSubjects)
  replaceArray(mock.banners, (banners || []).map(b => ({
    id: num(b.id), tag: '公告', title: b.title, subtitle: '', theme: 'banner-blue', icon: 'cuIcon-noticefill', imageUrl: b.imageUrl || ''
  })))
  replaceArray(mock.courses, mappedCourses)
  replaceArray(mock.videos, videoList)
  replaceArray(mock.classes, mappedClasses)
  replaceArray(mock.homework, homeworkList)
  replaceArray(mock.learningHistory, historyList.map(h => ({
    id: num(h.id),
    videoId: num(h.videoId),
    title: h.title,
    courseTitle: h.courseTitle || '',
    teacherName: h.teacherName || '',
    coverClass: 'cover-math',
    icon: 'cuIcon-video',
    progress: num(h.percent),
    durationText: formatDuration(h.duration),
    updatedAt: h.updatedAt
  })))
  replaceArray(mock.teacherVideos, teacherVideos)
  replaceArray(mock.pendingTeachers, pendingTeachers)
  replaceArray(mock.products, (products || []).map(p => ({
    id: num(p.id), type: num(p.type), refId: num(p.refId), title: p.title,
    price: num(p.price), originalPrice: num(p.originalPrice), durationDays: num(p.durationDays), status: 1
  })))
  replaceArray(mock.entitlements, (entitlements || []).map(e => ({
    id: num(e.id), userId: num(apiUser.id), type: num(e.type), refId: num(e.refId),
    orderId: null, startAt: e.startAt, expireAt: e.expireAt || null, status: 1, title: e.title
  })))
  mock.studyPlan = plan
  mock.timeAccount = Object.assign({}, mock.timeAccount, {
    userId: num(apiUser.id),
    balanceSeconds: num(account.balanceSeconds),
    totalEarned: num(account.totalEarned),
    totalConsumed: num(account.totalConsumed),
    updatedAt: ''
  })
  replaceArray(mock.timeTasks, tasks)
  replaceArray(mock.timeLedger, ((timeLedger && timeLedger.list) || []).map(l => ({
    id: num(l.id),
    direction: num(l.direction),
    title: l.source === 'ad' ? '看广告奖励' : l.source === 'read' ? '阅读奖励' : l.source === 'video' ? '看视频奖励' : '观看视频',
    seconds: num(l.seconds),
    createdAt: l.createdAt,
    balanceAfter: num(l.balanceAfter)
  })))
  replaceArray(mock.featureFlags, featureFlags.map(f => ({
    key: f.key, name: f.name, enabled: f.enabled ? 1 : 0, desc: f.description || f.desc || '', updatedAt: f.updatedAt || ''
  })))
  replaceArray(mock.featureWhitelist, featureWhitelist)
  mock.stats.teacher = teacherStats
  mock.stats.admin = adminStats
  mock.classMembers = classMembers
  mock.submissions = submissionsMap
  mock.classmates = (classMembers[mappedClasses[0] && mappedClasses[0].id] || []).slice()

  const current = mapUser(apiUser, role, app.globalData.teacherGrades || [], subjectsById, subjectsByCode, gradeById, mock.users[role])
  current.stats = role === 'teacher' ? teacherStats : role === 'admin' ? adminStats : studentStats
  app.globalData.userInfo = current
  mock.users[role] = current
  if (role === 'teacher') {
    mock.users.teacher = current
    mock.users.teacherPending = Object.assign({}, mock.users.teacherPending || current, { auditStatus: 1 })
  }
  app.globalData.remoteReady = true
  return true
}

async function login(app, role, silent) {
  if (!app.globalData.remoteLoginPromise) {
    const promise = (async () => {
      let data
      if (require('../config/index').AUTH_MODE === 'mock') {
        data = await api.devLogin(role === 'teacherPending' ? { openid: 'dev_teacher_pending' } : { role })
      } else {
        const code = await new Promise((resolve, reject) => {
          wx.login({ success: res => resolve(res.code), fail: reject })
        })
        data = await api.wxLogin(code)
      }
      api.setToken(data.token)
      app.globalData.remoteUser = data.user
      app.globalData.teacherGrades = data.teacherGrades || []
      const apiRole = num(data.user.role)
      const effectiveRole = apiRole === 9
        ? 'admin'
        : apiRole === 2
          ? (num(data.user.auditStatus) === 2 ? 'teacher' : 'teacherPending')
          : 'student'
      app.globalData.role = effectiveRole
      wx.setStorageSync('mockRole', effectiveRole)
      app.globalData.userInfo = mapUser(data.user, effectiveRole, data.teacherGrades || [], {}, {}, {}, app.globalData.mock.users[effectiveRole])
      app.globalData.remoteLoginPromise = null
      await hydrate(app)
      if (!silent) wx.showToast({ title: `已切换为${app.globalData.userInfo.roleName}`, icon: 'none' })
      notify(app)
      return app.globalData.userInfo
    })()
    app.globalData.remoteLoginPromise = promise
  }
  return app.globalData.remoteLoginPromise
}

async function adopt(app, data, role) {
  if (!data || !data.user) throw new Error('登录数据不完整')
  if (data.token) api.setToken(data.token)
  app.globalData.remoteUser = data.user
  app.globalData.teacherGrades = data.teacherGrades || []
  app.globalData.role = role || (num(data.user.role) === 9 ? 'admin' : num(data.user.role) === 2 ? 'teacher' : 'student')
  wx.setStorageSync('mockRole', app.globalData.role)
  app.globalData.userInfo = mapUser(data.user, app.globalData.role, data.teacherGrades || [], {}, {}, {}, app.globalData.mock.users[app.globalData.role])
  await hydrate(app)
  notify(app)
  return app.globalData.userInfo
}

async function refresh(app) {
  const ok = await hydrate(app)
  notify(app)
  return ok
}

function notify(app) {
  if (typeof app.notifyRemoteListeners === 'function') app.notifyRemoteListeners()
  const pages = getCurrentPages()
  const current = pages[pages.length - 1]
  if (!current) return
  if (typeof current.onRemoteData === 'function') {
    try { current.onRemoteData() } catch (err) { console.error('[remote notify]', err) }
    return
  }
  if (current.route === 'pages/index/index' && typeof current.onShow === 'function') {
    try { current.onShow() } catch (err) { console.error('[remote notify]', err) }
  }
}

module.exports = { login, adopt, hydrate, refresh, notify, mapUser }
