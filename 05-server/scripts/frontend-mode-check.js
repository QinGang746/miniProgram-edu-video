/* eslint-disable no-console */
// 小程序不同身份/视角模式前端测试：模式切换、首页/我的/班级/作业/视频/课程/老师页/管理页入口可见性与守卫
const path = require('path')
const fs = require('fs')
const root = path.join(__dirname, '..', '..', '01-miniprogram')
const storage = {}
let modalLog = []
let toastLog = []
function setPath(obj, key, val) { const parts = key.split('.'); let cur = obj; for (let i = 0; i < parts.length - 1; i += 1) { if (!cur[parts[i]]) cur[parts[i]] = {}; cur = cur[parts[i]] } cur[parts[parts.length - 1]] = val }

global.wx = {
  getStorageSync: k => storage[k] === undefined ? '' : storage[k],
  setStorageSync: (k, v) => { storage[k] = v },
  removeStorageSync: k => { delete storage[k] },
  getWindowInfo: () => ({ statusBarHeight: 20 }),
  getMenuButtonBoundingClientRect: () => ({ bottom: 64, top: 20 }),
  showToast: o => { toastLog.push(o.title || '') },
  showLoading: () => {}, hideLoading: () => {},
  showModal: o => { modalLog.push({ title: o.title || '', content: o.content || '' }); if (o.success) setTimeout(() => o.success({ confirm: false, cancel: true }), 0) },
  navigateTo: () => {}, switchTab: () => {}, redirectTo: () => {}, navigateBack: () => {},
  request(o) {
    const opt = { method: o.method || 'GET', headers: o.header || {} }
    if (o.data !== undefined) opt.body = JSON.stringify(o.data)
    fetch(o.url, opt).then(async r => o.success({ statusCode: r.status, data: await r.json() })).catch(e => o.fail({ errMsg: e.message }))
  },
  login: o => o.success({ code: 'x' }),
  chooseMedia: () => {},
  getFileSystemManager: () => ({ readFile() {}, writeFile() {}, unlinkSync() {} })
}
let app
global.App = o => { app = o }
global.getApp = () => app
global.getCurrentPages = () => []
let def
global.Page = o => { def = o }
const cfg = require(path.join(root, 'config/index'))
cfg.BASE_URL = 'http://127.0.0.1:3100/api'
cfg.STATIC_BASE_URL = 'http://127.0.0.1:3100'
cfg.WEB_UPLOAD_URL = 'http://127.0.0.1:3100/upload'
cfg.USE_MOCK = false
cfg.AUTH_MODE = 'mock'
require(path.join(root, 'app.js'))
const results = []
function record(group, name, pass, detail) {
  results.push({ group, name, pass: !!pass, detail: detail === undefined ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail)) })
  console.log(`${pass ? '  ✓' : '  ✗'} [${group}] ${name}${pass ? '' : ' => ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`)
}
function inst(opts, pagePath) {
  const page = Object.assign({}, opts)
  page.data = JSON.parse(JSON.stringify(opts.data || {}))
  page.route = pagePath
  page.setData = function (patch, cb) { Object.keys(patch).forEach(k => setPath(this.data, k, patch[k])); if (cb) cb() }
  page.getTabBar = () => null
  return page
}
async function page(pagePath, options = {}) {
  def = null
  delete require.cache[require.resolve(path.join(root, pagePath))]
  require(path.join(root, pagePath))
  const p = inst(def, pagePath)
  global.getCurrentPages = () => [p]
  modalLog = []
  if (p.onLoad) await p.onLoad(options)
  if (p.onShow) await p.onShow()
  return p
}
const sleep = ms => new Promise(r => setTimeout(r, ms))
function lastModal() { return modalLog[modalLog.length - 1] || null }

;(async () => {
  app.onLaunch()
  await app.whenReady()
  await sleep(300)

  // ================= 学生 =================
  record('学生', '初始角色为学生', app.globalData.userInfo.roleKey === 'student', app.globalData.userInfo.roleKey)
  record('学生', '模式选项仅学习模式', app.getModeOptions().length === 1 && app.getViewRole() === 'student', app.getModeOptions())
  let p = await page('pages/index/index.js')
  record('学生', '首页展示学生视角', p.data.role === 'student' && Array.isArray(p.data.subjectsForGrade) && p.data.subjectsForGrade.length > 0, { role: p.data.role })
  p = await page('pages/my/index.js')
  const stuMenuKeys = (p.data.menus || []).map(m => m.key)
  record('学生', '我的菜单包含学习入口（计划/时长/班级/作业）', ['plan', 'time', 'class', 'history', 'homework'].every(k => stuMenuKeys.includes(k)), stuMenuKeys)
  p = await page('pages/class/list.js')
  record('学生', '班级页可加入班级、不可创建', p.data.canJoin === true && p.data.canCreate === false, { canJoin: p.data.canJoin, canCreate: p.data.canCreate })
  p = await page('pages/video/play.js', { id: 202 })
  record('学生', '视频详情不显示老师管理入口', p.data.showManage === false && p.data.viewRole === 'student', { showManage: p.data.showManage, viewRole: p.data.viewRole })
  p = await page('pages/course/detail.js', { id: 101 })
  record('学生', '课程详情不显示老师管理卡片', p.data.canManage === false && p.data.role === 'student', { canManage: p.data.canManage, role: p.data.role })
  p = await page('pages/teacher/upload.js')
  record('学生', '直接进入上传页被拦截', p.data.gradeOptions.length === 0 && /老师模式/.test((lastModal() || {}).title || ''), lastModal())
  p = await page('pages/admin/review.js')
  record('学生', '直接进入老师审核页被拦截', /无权限/.test((lastModal() || {}).title || ''), lastModal())
  p = await page('pages/my/login-code.js')
  await sleep(500)
  record('学生', '我的-登录验证码页展示 6 位验证码与倒计时', /^\d{6}$/.test(String(p.data.code || '')) && p.data.remainingSeconds > 0, { code: p.data.code, remaining: p.data.remainingSeconds })
  p = await page('pages/my/account.js')
  await sleep(500)
  record('学生', '我的-账号资料页展示用户名并支持手机号绑定', String(p.data.username || '').startsWith('u') && p.data.error === '', { username: p.data.username, phone: p.data.phone })

  // ================= 老师：老师模式 =================
  await app.setRole('teacher', true)
  app.setViewMode('work')
  await sleep(400)
  record('老师-老师模式', '默认/当前为老师模式', app.getViewMode() === 'work' && app.getViewRole() === 'teacher', { mode: app.getViewMode(), view: app.getViewRole() })
  p = await page('pages/index/index.js')
  record('老师-老师模式', '首页展示老师工作台', p.data.role === 'teacher' && p.data.teacherStats && p.data.teacherStats.videoCount >= 0, { role: p.data.role })
  p = await page('pages/my/index.js')
  const tMenuKeys = (p.data.menus || []).map(m => m.key)
  record('老师-老师模式', '我的菜单包含上传/视频/布置作业/班级', ['upload', 'videos', 'homeworkEdit', 'class'].every(k => tMenuKeys.includes(k)), tMenuKeys)
  p = await page('pages/teacher/upload.js')
  record('老师-老师模式', '可进入上传页', p.data.gradeOptions.length > 0, { grades: p.data.gradeOptions.length, modal: lastModal() })
  p = await page('pages/teacher/videos.js')
  record('老师-老师模式', '可进入我的视频页', !/老师模式/.test((lastModal() || {}).title || ''), lastModal())
  p = await page('pages/class/list.js')
  record('老师-老师模式', '班级页可创建班级、不显示加入', p.data.canCreate === true && p.data.canJoin === false && p.data.role === 'teacher', { canCreate: p.data.canCreate, canJoin: p.data.canJoin })
  p = await page('pages/video/play.js', { id: 203 })
  record('老师-老师模式', '自己的视频详情显示管理入口', p.data.showManage === true, { showManage: p.data.showManage, isOwner: p.data.isOwner })
  p = await page('pages/video/play.js', { id: 3002 })
  record('老师-老师模式', '其他老师视频不显示管理入口', p.data.showManage === false, { showManage: p.data.showManage, isOwner: p.data.isOwner })
  p = await page('pages/course/detail.js', { id: 101 })
  record('老师-老师模式', '自己的课程详情显示管理卡片', p.data.canManage === true && p.data.role === 'teacher', { canManage: p.data.canManage })
  p = await page('pages/course/detail.js', { id: 2001 })
  record('老师-老师模式', '他人课程不显示管理卡片', p.data.canManage === false, { canManage: p.data.canManage })
  p = await page('pages/admin/review.js')
  record('老师-老师模式', '不能进入老师审核页', /无权限/.test((lastModal() || {}).title || ''), lastModal())
  p = await page('pages/class/join.js')
  record('老师', '直接进入加入班级页被拦截', /无权限/.test((lastModal() || {}).title || ''), lastModal())
  p = await page('pages/homework/submit.js', { id: 601 })
  record('老师', '直接进入作业提交页被拦截', /无权限/.test((lastModal() || {}).title || ''), lastModal())

  // ================= 老师：学习模式 =================
  app.setViewMode('study')
  await sleep(200)
  record('老师-学习模式', '切换到学习模式后视角为学生', app.getViewRole() === 'student', { mode: app.getViewMode(), view: app.getViewRole() })
  p = await page('pages/index/index.js')
  record('老师-学习模式', '首页展示学生视角（年级/学科/最新视频）', p.data.role === 'student' && p.data.subjectsForGrade.length > 0, { role: p.data.role, subjects: p.data.subjectsForGrade.length })
  p = await page('pages/my/index.js')
  const tsMenuKeys = (p.data.menus || []).map(m => m.key)
  record('老师-学习模式', '我的菜单为学习菜单（无上传/管理菜单）', tsMenuKeys.includes('plan') && tsMenuKeys.includes('history') && !tsMenuKeys.includes('upload') && !tsMenuKeys.includes('homeworkEdit'), tsMenuKeys)
  p = await page('pages/video/play.js', { id: 203 })
  record('老师-学习模式', '自己的视频详情隐藏上传/管理入口（权限展示不泄露）', p.data.showManage === false && p.data.role === 'teacher' && p.data.viewRole === 'student', { showManage: p.data.showManage, viewRole: p.data.viewRole })
  p = await page('pages/course/detail.js', { id: 101 })
  record('老师-学习模式', '自己的课程详情隐藏老师管理卡片', p.data.canManage === false && p.data.role === 'student', { canManage: p.data.canManage, role: p.data.role })
  p = await page('pages/teacher/upload.js')
  record('老师-学习模式', '直接进入上传页被模式守卫拦截', p.data.gradeOptions.length === 0 && /老师模式/.test((lastModal() || {}).title || ''), lastModal())
  p = await page('pages/class/create.js')
  record('老师-学习模式', '直接进入建班页被模式守卫拦截', /老师模式/.test((lastModal() || {}).title || ''), lastModal())
  p = await page('pages/class/list.js')
  record('老师-学习模式', '班级页显示我的班级且不出现加入/创建按钮', p.data.canJoin === false && p.data.canCreate === false && p.data.role === 'student', { canJoin: p.data.canJoin, canCreate: p.data.canCreate, role: p.data.role, classes: p.data.classes.length })
  p = await page('pages/admin/review.js')
  record('老师-学习模式', '仍不能进入管理员页', /无权限/.test((lastModal() || {}).title || ''), lastModal())

  // 学习模式仍然可以学习/记录进度
  p = await page('pages/video/play.js', { id: 3002 })
  record('老师-学习模式', '可打开其他老师视频详情（按学生权益判定）', p.data.video && p.data.video.id === 3002 && p.data.locked === (p.data.video.access ? true : p.data.locked), { locked: p.data.locked, timeRequired: p.data.timeRequired })

  // 模式切换交互
  app.setViewMode('study')
  p = await page('pages/my/index.js')
  p.onModeChange({ currentTarget: { dataset: { mode: 'work' } } })
  await sleep(300)
  record('老师-模式切换', '我的页切换回老师模式生效', app.getViewMode() === 'work' && app.getViewRole() === 'teacher' && p.data.viewRole === 'teacher', { mode: app.getViewMode(), view: p.data.viewRole, menus: (p.data.menus || []).map(m => m.key) })

  // ================= 管理员：管理员模式 =================
  await app.setRole('admin', true)
  app.setViewMode('manage')
  await sleep(500)
  record('管理员-管理员模式', '模式选项包含学习/老师/管理员', app.getModeOptions().map(o => o.key).join(',') === 'study,teacher,manage', app.getModeOptions())
  p = await page('pages/index/index.js')
  record('管理员-管理员模式', '首页展示管理员平台视角', p.data.role === 'admin' && p.data.adminStats && p.data.adminStats.userCount > 0, { role: p.data.role })
  p = await page('pages/my/index.js')
  const amMenuKeys = (p.data.menus || []).map(m => m.key)
  record('管理员-管理员模式', '我的菜单为管理菜单且功能开关已隐藏', amMenuKeys.includes('review') && !amMenuKeys.includes('features') && !amMenuKeys.includes('upload'), amMenuKeys)
  p = await page('pages/admin/review.js')
  record('管理员-管理员模式', '可进入老师审核页', !/无权限/.test((lastModal() || {}).title || ''), lastModal())
  record('管理员-管理员模式', '功能开关页已移除（app.json 不再注册）', !fs.readFileSync(path.join(root, 'app.json'), 'utf8').includes('admin/features'), 'app.json')
  p = await page('pages/video/play.js', { id: 3013 })
  record('管理员-管理员模式', '视频详情不显示老师上传管理入口（需切老师模式）', p.data.showManage === false && p.data.locked === false, { showManage: p.data.showManage, locked: p.data.locked })

  // ================= 管理员：老师模式 =================
  app.setViewMode('teacher')
  await sleep(200)
  record('管理员-老师模式', '视角切换为老师', app.getViewMode() === 'teacher' && app.getViewRole() === 'teacher', { mode: app.getViewMode(), view: app.getViewRole() })
  p = await page('pages/index/index.js')
  record('管理员-老师模式', '首页展示老师工作台', p.data.role === 'teacher', { role: p.data.role })
  p = await page('pages/my/index.js')
  const atMenuKeys = (p.data.menus || []).map(m => m.key)
  record('管理员-老师模式', '我的菜单为老师菜单（上传/视频/布置作业）', ['upload', 'videos', 'homeworkEdit', 'class'].every(k => atMenuKeys.includes(k)) && !atMenuKeys.includes('review'), atMenuKeys)
  p = await page('pages/teacher/upload.js')
  record('管理员-老师模式', '可进入上传页且可选全部年级', p.data.gradeOptions.length === 12 && p.data.gradeNames.length === 12, { grades: p.data.gradeOptions.length, modal: lastModal() })
  p = await page('pages/class/create.js')
  record('管理员-老师模式', '可进入创建班级页', p.data.gradeOptions.length === 12, { grades: p.data.gradeOptions.length, modal: lastModal() })
  p = await page('pages/class/list.js')
  record('管理员-老师模式', '班级页为老师视角可创建、只显示自己创建的班级', p.data.role === 'teacher' && p.data.canCreate === true && p.data.canJoin === false && p.data.classes.every(c => Number(c.teacherId) === Number(app.globalData.userInfo.id)), { classes: p.data.classes.map(c => c.id), canCreate: p.data.canCreate })
  p = await page('pages/homework/list.js')
  record('管理员-老师模式', '作业页为老师视角且只显示自己的作业', p.data.role === 'teacher' && p.data.allList.every(h => Number(h.teacherId) === Number(app.globalData.userInfo.id)), { count: p.data.allList.length, teacherId: app.globalData.userInfo.id })
  p = await page('pages/video/play.js', { id: 3013 })
  record('管理员-老师模式', '视频详情因管理员 owner 展示管理入口', p.data.showManage === true && p.data.locked === false, { showManage: p.data.showManage, locked: p.data.locked })
  p = await page('pages/admin/review.js')
  record('管理员-老师模式', '切到老师模式后不能进管理员老师审核页', /无权限/.test((lastModal() || {}).title || ''), lastModal())

  // ================= 管理员：学习模式 =================
  app.setViewMode('study')
  await sleep(200)
  p = await page('pages/index/index.js')
  record('管理员-学习模式', '首页展示学生视角', p.data.role === 'student' && p.data.subjectsForGrade.length > 0, { role: p.data.role })
  p = await page('pages/my/index.js')
  const asMenuKeys = (p.data.menus || []).map(m => m.key)
  record('管理员-学习模式', '我的菜单为学习菜单且不含购买入口', asMenuKeys.includes('plan') && asMenuKeys.includes('history') && !asMenuKeys.includes('vip') && !asMenuKeys.includes('purchases') && !asMenuKeys.includes('upload'), asMenuKeys)
  p = await page('pages/video/play.js', { id: 3013 })
  record('管理员-学习模式', '视频详情隐藏老师管理入口（管理员仍免权益可看）', p.data.showManage === false && p.data.locked === false, { showManage: p.data.showManage, locked: p.data.locked })
  p = await page('pages/course/detail.js', { id: 101 })
  record('管理员-学习模式', '课程详情隐藏管理卡片', p.data.canManage === false && p.data.role === 'student', { canManage: p.data.canManage })
  p = await page('pages/teacher/upload.js')
  record('管理员-学习模式', '直接进入上传页被模式守卫拦截', p.data.gradeOptions.length === 0 && /老师模式/.test((lastModal() || {}).title || ''), lastModal())
  p = await page('pages/class/list.js')
  record('管理员-学习模式', '班级页不出现加入班级入口', p.data.canJoin === false && p.data.role === 'student', { canJoin: p.data.canJoin, role: p.data.role })

  const failed = results.filter(r => !r.pass)
  console.log(`\n前端模式检查：共 ${results.length} 项，通过 ${results.length - failed.length}，失败 ${failed.length}`)
  if (process.env.TEST_RESULT_JSON) fs.writeFileSync(process.env.TEST_RESULT_JSON, JSON.stringify({ results }, null, 2))
  process.exit(failed.length ? 1 : 0)
})().catch(err => { console.error(err); process.exit(1) })
