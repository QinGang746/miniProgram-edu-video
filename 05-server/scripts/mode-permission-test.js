/* eslint-disable no-console */
// 角色/模式权限矩阵测试：验证后端接口权限隔离（mode 仅前端展示，不改变真实角色权限）
const API = process.env.TEST_API || 'http://127.0.0.1:3100/api'

const results = []
function record(group, name, pass, detail) {
  results.push({ group, name, pass: !!pass, detail: detail === undefined ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail)) })
  console.log(`${pass ? '  ✓' : '  ✗'} [${group}] ${name}${pass ? '' : ' => ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`)
}

async function req(path, method = 'GET', token, body) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = 'Bearer ' + token
  const res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined })
  let json = null
  try { json = await res.json() } catch (e) { json = { code: res.status, msg: 'non-json' } }
  return { status: res.status, body: json }
}

async function login(payload) {
  const r = await req('/auth/dev-login', 'POST', null, payload)
  if (r.body.code !== 0) throw new Error('login failed ' + JSON.stringify(r.body))
  return { token: r.body.data.token, user: r.body.data.user }
}

async function expectOk(group, name, token, path, method = 'GET', body) {
  const r = await req(path, method, token, body)
  record(group, name, r.body.code === 0, r.body)
  return r.body
}
async function expectDenied(group, name, token, path, method = 'GET', body) {
  const r = await req(path, method, token, body)
  record(group, name, r.body.code !== 0 && [401, 403].includes(r.status), { status: r.status, body: r.body })
  return r.body
}

;(async () => {
  const student = await login({ role: 'student' })
  const teacher = await login({ role: 'teacher' })
  const pending = await login({ openid: 'demo_teacher_1107' })
  const admin = await login({ role: 'admin' })
  record('登录', '学生/老师/待审核老师/管理员 dev-login', !!student.token && !!teacher.token && !!pending.token && !!admin.token)

  // ---------- 学生 ----------
  const G = '学生'
  await expectOk(G, '浏览课程/视频列表', student.token, '/videos?limit=5')
  await expectOk(G, '学习记录写入', student.token, '/learning/record', 'POST', { videoId: 201, progress: 10, duration: 600 })
  await expectOk(G, '阅读时长账户', student.token, '/time/account')
  await expectOk(G, '学习计划查询', student.token, '/study-plan')
  await expectDenied(G, '不能创建课程', student.token, '/courses', 'POST', { subjectId: 2, grade: 8, title: 'x' })
  await expectDenied(G, '不能创建班级', student.token, '/classes', 'POST', { name: 'x', grade: 8 })
  await expectDenied(G, '不能布置作业', student.token, '/homework', 'POST', { classId: 1, title: 'x', content: 'y' })
  await expectDenied(G, '不能生成上传码', student.token, '/upload/ticket', 'POST', {})
  await expectDenied(G, '不能初始化上传', student.token, '/upload/init', 'POST', { fileName: 'a.mp4', fileType: 'video', subjectId: 2, fileSize: 100000, totalChunks: 1, chunkSize: 100000 })
  await expectDenied(G, '不能查看老师工作台', student.token, '/teacher/videos')
  await expectDenied(G, '不能查看老师统计', student.token, '/teacher/stats')
  await expectDenied(G, '不能访问管理后台统计', student.token, '/admin/stats')
  await expectDenied(G, '不能访问老师列表', student.token, '/admin/teachers')
  await expectDenied(G, '不能修改功能开关', student.token, '/admin/features/ai_solver', 'PUT', { enabled: true })
  await expectDenied(G, '不能审核老师', student.token, '/admin/teachers/1107/audit', 'POST', { status: 2 })

  // ---------- 老师（已审核） ----------
  const T = '老师'
  await expectOk(T, '查看老师统计', teacher.token, '/teacher/stats')
  await expectOk(T, '查看我的视频', teacher.token, '/teacher/videos')
  await expectOk(T, '查看我的课程', teacher.token, '/teacher/courses')
  await expectOk(T, '生成上传码', teacher.token, '/upload/ticket', 'POST', {})
  await expectDenied(T, '不能访问管理后台统计', teacher.token, '/admin/stats')
  await expectDenied(T, '不能访问老师列表', teacher.token, '/admin/teachers')
  await expectDenied(T, '不能修改功能开关', teacher.token, '/admin/features/ai_solver', 'PUT', { enabled: true })
  await expectDenied(T, '不能审核老师', teacher.token, '/admin/teachers/1107/audit', 'POST', { status: 2 })
  await expectDenied(T, '不能禁用用户', teacher.token, '/admin/users/1/status', 'PUT', { status: 0 })
  await expectDenied(T, '不能以学生身份加入班级', teacher.token, '/classes/join', 'POST', { inviteCode: 'DEMO01' })
  await expectDenied(T, '不能以学生身份提交作业', teacher.token, '/homework/1/submit', 'POST', { content: 'x' })
  await expectDenied(T, '不能修改他人班级', teacher.token, '/classes/5001', 'PUT', { name: 'hack' })
  await expectDenied(T, '不能操作他人视频', teacher.token, '/videos/3001', 'PUT', { title: 'hack' })
  await expectDenied(T, '不能删除他人视频', teacher.token, '/videos/3001', 'DELETE')
  await expectDenied(T, '不能批改他人作业提交', teacher.token, '/homework/submissions/7002/grade', 'POST', { score: 100, comment: 'hack' })

  // 视频访问判定
  const ownVip = await req('/videos/203/access', 'GET', teacher.token)
  record('老师-视频权益', '自己的 VIP 视频按 owner 放行', ownVip.body.code === 0 && ownVip.body.data.allowed === true && ownVip.body.data.owner === true, ownVip.body)
  const otherVip = await req('/videos/3002/access', 'GET', teacher.token)
  record('老师-视频权益', '其他老师的 VIP 视频需 VIP 或阅读时长（非 owner）', otherVip.body.code === 0 && otherVip.body.data.owner === false && otherVip.body.data.timeRequired === true, otherVip.body)
  const otherPaid = await req('/videos/3003/access', 'GET', teacher.token)
  record('老师-视频权益', '其他老师的系列视频未购买时锁定', otherPaid.body.code === 0 && otherPaid.body.data.owner === false && otherPaid.body.data.locked === true, otherPaid.body)
  const ownPaid = await req('/videos/203/access', 'GET', teacher.token)
  record('老师-视频权益', '自己的系列视频免费（owner）', ownPaid.body.code === 0 && ownPaid.body.data.allowed === true, ownPaid.body)

  // ---------- 待审核老师 ----------
  const P = '待审核老师'
  await expectDenied(P, '不能查看老师视频', pending.token, '/teacher/videos')
  const pendingStats = await req('/teacher/stats', 'GET', pending.token)
  record(P, '老师统计不泄露数据（返回全 0 占位）', pendingStats.body.code === 0 && pendingStats.body.data.videoCount === 0 && pendingStats.body.data.classCount === 0 && pendingStats.body.data.homeworkCount === 0, pendingStats.body)
  await expectDenied(P, '不能生成上传码', pending.token, '/upload/ticket', 'POST', {})
  await expectDenied(P, '不能创建班级', pending.token, '/classes', 'POST', { name: 'x', grade: 8 })
  await expectDenied(P, '不能布置作业', pending.token, '/homework', 'POST', { classId: 1, title: 'x', content: 'y' })
  await expectOk(P, '可浏览公开视频', pending.token, '/videos?limit=5')

  // ---------- 管理员 ----------
  const A = '管理员'
  await expectOk(A, '平台统计', admin.token, '/admin/stats')
  await expectOk(A, '老师列表', admin.token, '/admin/teachers?pageSize=10')
  await expectOk(A, '老师工作台统计', admin.token, '/teacher/stats')
  await expectOk(A, '管理员老师模式-我的课程', admin.token, '/teacher/courses')
  await expectOk(A, '管理员老师模式-我的视频', admin.token, '/teacher/videos')
  await expectOk(A, '生成上传码（老师能力）', admin.token, '/upload/ticket', 'POST', {})
  const grades = await req('/grades/5/subjects', 'GET', admin.token)
  const subjectId = grades.body.data && grades.body.data[0] && grades.body.data[0].id
  const course = await req('/courses', 'POST', admin.token, { subjectId, grade: 5, title: '模式测试课程', intro: 'test' })
  record(A, '管理员创建课程（跨年级）', course.body.code === 0, course.body)
  const cls = await req('/classes', 'POST', admin.token, { name: '模式测试班级', grade: 5, subjectId })
  record(A, '管理员创建班级', cls.body.code === 0, cls.body)
  let homeworkId = null
  if (cls.body.code === 0) {
    const hw = await req('/homework', 'POST', admin.token, { classId: cls.body.data.id, title: '模式测试作业', content: 'test', status: 1 })
    record(A, '管理员布置作业', hw.body.code === 0, hw.body)
    homeworkId = hw.body.data && hw.body.data.id
    const stats = await req('/teacher/stats', 'GET', admin.token)
    record(A, '管理员老师统计包含自己创建的班级/作业', stats.body.code === 0 && stats.body.data.classCount >= 1 && stats.body.data.homeworkCount >= 1, stats.body)
    await expectDenied(A, '不能修改他人班级（归属校验）', admin.token, '/classes/5001', 'PUT', { name: 'hack' })
    await expectDenied(A, '不能以学生身份加入班级', admin.token, '/classes/join', 'POST', { inviteCode: 'DEMO01' })
    if (homeworkId) await expectDenied(A, '不能以学生身份提交作业', admin.token, '/homework/' + homeworkId + '/submit', 'POST', { content: 'x' })
  }
  const adminPaid = await req('/videos/3013/access', 'GET', admin.token)
  record('管理员-视频权益', '付费单视频直接放行（owner）', adminPaid.body.code === 0 && adminPaid.body.data.allowed === true && adminPaid.body.data.locked === false, adminPaid.body)
  const adminSeries = await req('/videos/3003/access', 'GET', admin.token)
  record('管理员-视频权益', '系列视频直接放行（owner）', adminSeries.body.code === 0 && adminSeries.body.data.allowed === true, adminSeries.body)

  // ---------- 前端模式不可越权（模式只是客户端展示，不改变接口角色） ----------
  // 同一 token 调用：管理员切学习模式后仍能通过老师接口，但这是账号真实权限；学生任何情况下都不能调老师/管理接口
  // 另外检查 JWT 中不包含可被客户端篡改的 role 字段：token payload 只有 uid/scope
  const payload = JSON.parse(Buffer.from(admin.token.split('.')[1], 'base64url').toString('utf8'))
  record('令牌安全', 'JWT 仅携带 uid/scope，角色每次由服务端数据库加载', payload.uid && payload.scope === 'app' && payload.role === undefined, payload)

  console.log('\n测试数据清理用：', JSON.stringify({ courseId: course.body.data && course.body.data.id, classId: cls.body.data && cls.body.data.id, homeworkId }))
  const failed = results.filter(r => !r.pass)
  console.log(`\nAPI 权限矩阵：共 ${results.length} 项，通过 ${results.length - failed.length}，失败 ${failed.length}`)
  if (process.env.TEST_RESULT_JSON) require('fs').writeFileSync(process.env.TEST_RESULT_JSON, JSON.stringify({ results, testData: { courseId: course.body.data && course.body.data.id, classId: cls.body.data && cls.body.data.id, homeworkId } }, null, 2))
  process.exit(failed.length ? 1 : 0)
})().catch(err => { console.error(err); process.exit(1) })
