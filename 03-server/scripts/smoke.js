/* eslint-disable no-console */
// 后端端到端冒烟测试：先启动服务，再执行 node scripts/smoke.js
// 会创建测试班级/作业/视频；建议在本地或测试库执行。
const assert = require('assert')

const BASE = process.env.API_BASE || 'http://127.0.0.1:3100/api'
const tokens = {}
let passed = 0

async function request(who, path, options = {}, expectedCode = 0) {
  const headers = { ...(options.headers || {}) }
  if (who && tokens[who]) headers.Authorization = `Bearer ${tokens[who]}`
  const response = await fetch(BASE + path, { ...options, headers })
  const body = await response.json()
  if (expectedCode === 0) {
    assert.strictEqual(body.code, 0, `${path} -> ${body.code} ${body.msg}`)
  } else {
    assert.strictEqual(body.code, expectedCode, `${path} expected ${expectedCode}, got ${body.code} ${body.msg}`)
  }
  return body.data
}

async function json(who, path, method, data, expectedCode = 0) {
  return request(who, path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data)
  }, expectedCode)
}

function pass(name) {
  passed += 1
  console.log(`  ✓ ${name}`)
}

async function login(role) {
  const data = await json(null, '/auth/dev-login', 'POST', { role })
  tokens[role] = data.token
  return data.user
}

async function main() {
  console.log(`API: ${BASE}`)
  const health = await request(null, '/health')
  assert.strictEqual(health.db, true)
  pass('health + MySQL')

  const student = await login('student')
  const teacher = await login('teacher')
  await login('admin')
  assert.strictEqual(student.role, 1)
  assert.strictEqual(teacher.role, 2)
  pass('dev-login 三种角色')

  const grade1Subjects = await request('student', '/grades/1/subjects')
  assert.ok(!grade1Subjects.some(s => s.code === 'physics'))
  const grade8Subjects = await request('student', '/grades/8/subjects')
  assert.ok(grade8Subjects.some(s => s.code === 'physics'))
  pass('年级-学科映射（一年级无物理）')

  const videos = await request('student', '/videos?grade=8')
  assert.ok(videos.length >= 3)
  const vipVideo = videos.find(v => v.id === 202)
  assert.ok(vipVideo)
  const vipDetail = await request('student', '/videos/202')
  assert.strictEqual(vipDetail.access.timeRequired, true)
  pass('视频列表 + VIP 视频访问信息')

  const account0 = await request('student', '/time/account')
  const session = await json('student', '/time/session/start', 'POST', { videoId: 202 })
  await json('student', '/time/session/heartbeat', 'POST', { sessionId: session.sessionId, deltaSeconds: 15 })
  await json('student', '/time/session/heartbeat', 'POST', { sessionId: session.sessionId, deltaSeconds: 200 })
  const ended = await json('student', '/time/session/end', 'POST', { sessionId: session.sessionId })
  assert.strictEqual(ended.balance, account0.balanceSeconds - 45)
  pass('非 VIP 心跳扣时长，单次增量上限 30 秒')

  const vipOrder = await json('student', '/orders', 'POST', { productId: 1001 })
  await json('student', `/orders/${vipOrder.orderNo}/pay`, 'POST')
  const vipAccess = await request('student', '/videos/202')
  assert.strictEqual(vipAccess.access.vipExempt, true)
  const account1 = await request('student', '/time/account')
  const vipSession = await json('student', '/time/session/start', 'POST', { videoId: 202 })
  await json('student', '/time/session/heartbeat', 'POST', { sessionId: vipSession.sessionId, deltaSeconds: 30 })
  const vipEnded = await json('student', '/time/session/end', 'POST', { sessionId: vipSession.sessionId })
  assert.strictEqual(vipEnded.balance, account1.balanceSeconds)
  pass('VIP 支付 + VIP 会员免阅读时长')

  const plan = await json('student', '/study-plan', 'POST', {
    subjectId: 2, targetScore: 95, targetDate: '2027-06-01', dailyMinutes: 45, weeklyVideos: 6
  })
  assert.strictEqual(plan.plan.targetScore, 95)
  await json('student', `/study-plan/${plan.plan.id}`, 'PUT', { dailyMinutes: 60 })
  pass('学习计划创建/修改')

  const newClass = await json('teacher', '/classes', 'POST', {
    name: `后端测试班-${Date.now()}`, grade: 8, subjectId: 2, intro: 'smoke test'
  })
  assert.ok(newClass.id && newClass.inviteCode)
  await json('student', '/classes/join', 'POST', { inviteCode: newClass.inviteCode })
  const classDetail = await request('student', `/classes/${newClass.id}`)
  assert.strictEqual(classDetail.myRole, 'student')
  pass('老师建班 + 学生邀请码加入')

  const homework = await json('teacher', '/homework', 'POST', {
    classId: newClass.id, subjectId: 2, title: '后端测试作业', content: '完成测试题',
    deadline: '2027-01-01 23:59:59', status: 1
  })
  const submission = await json('student', `/homework/${homework.id}/submit`, 'POST', { content: '我的答案' })
  await json('teacher', `/homework/submissions/${submission.id}/grade`, 'POST', { score: 91, comment: '思路清晰' })
  const graded = await request('student', `/homework/${homework.id}`)
  assert.strictEqual(graded.mySubmission.score, 91)
  await json('student', `/homework/${homework.id}/submit`, 'POST', { content: '重复提交' }, 3002)
  pass('作业提交、批改、已批改拒绝重复提交')

  const past = await json('teacher', '/homework', 'POST', {
    classId: newClass.id, subjectId: 2, title: '已截止作业', content: 'test',
    deadline: '2020-01-01 00:00:00', status: 1
  })
  await json('student', `/homework/${past.id}/submit`, 'POST', { content: '迟到' }, 3001)
  pass('截止时间校验（3001）')

  const ticket = await json('teacher', '/upload/ticket', 'POST', {})
  const redeemed = await json(null, '/upload/ticket/redeem', 'POST', { code: ticket.code })
  assert.ok(redeemed.uploadToken && redeemed.courses.length)
  await json(null, '/upload/ticket/redeem', 'POST', { code: ticket.code }, 2001)
  pass('电脑上传码一次性兑换')

  const fileSize = 100000
  const uploadInit = await json('teacher', '/upload/init', 'POST', {
    fileName: 'smoke-test.mp4', fileSize, totalChunks: 2, chunkSize: 65536,
    subjectId: 2, courseId: 101, fileType: 'video'
  })
  for (const [index, size] of [[0, 65536], [1, 34464]]) {
    const form = new FormData()
    form.append('uploadId', uploadInit.uploadId)
    form.append('index', String(index))
    form.append('chunk', new Blob([Buffer.alloc(size, 1)]), 'part')
    const res = await request('teacher', '/upload/chunk', { method: 'POST', body: form })
    assert.strictEqual(res.index, index)
  }
  const completed = await json('teacher', '/upload/complete', 'POST', { uploadId: uploadInit.uploadId })
  assert.ok(completed.relativeUrl.startsWith('/static/edu/videos/math/'))
  const media = await fetch(`http://127.0.0.1:3100${completed.relativeUrl}`)
  assert.strictEqual(media.status, 200)
  const video = await json('teacher', '/videos', 'POST', {
    uploadId: uploadInit.uploadId, courseId: 101, title: `冒烟视频-${Date.now()}`,
    description: 'smoke', accessType: 0, duration: 120
  })
  const publicVideos = await request('student', '/videos?grade=8')
  assert.ok(publicVideos.some(v => v.id === video.id))
  pass('分片上传、合并、静态文件、视频入库')

  const stats = await request('teacher', '/teacher/stats')
  assert.ok(stats.videoCount >= 5 && stats.classCount >= 3)
  pass('老师工作台统计')

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
  const imageForm = new FormData()
  imageForm.append('file', new Blob([png], { type: 'image/png' }), 'test.png')
  const image = await request('student', '/upload/image', { method: 'POST', body: imageForm })
  assert.ok(image.relativeUrl.startsWith('/static/edu/images/'))
  const imageRes = await fetch(`http://127.0.0.1:3100${image.relativeUrl}`)
  assert.strictEqual(imageRes.status, 200)
  pass('图片上传与静态访问')

  const solved = await json('student', '/ai/solve', 'POST', { question: '一次函数怎么画图？' })
  assert.ok(solved.taskId && solved.answer.steps.length)
  const grading = await json('teacher', '/ai/grade', 'POST', { studentAnswer: '答案 42' })
  assert.ok(grading.suggestion.suggestedScore >= 0)
  pass('AI 解题 / AI 批改（mock）')

  const flags = await request('admin', '/admin/features/ai_solver')
  const studentScopes = flags.whitelist.filter(w =>
    (w.scopeType === 1 && w.scopeValue === '1') ||
    (w.scopeType === 3 && w.scopeValue === '8')
  )
  for (const scope of studentScopes) {
    await request('admin', `/admin/features/ai_solver/whitelist/${scope.id}`, { method: 'DELETE' })
  }
  await json('admin', '/admin/features/ai_solver', 'PUT', { enabled: false })
  await json('student', '/ai/solve', 'POST', { question: '被拦截' }, 403)
  await json('admin', '/admin/features/ai_solver', 'PUT', { enabled: true })
  for (const scope of studentScopes) {
    await json('admin', '/admin/features/ai_solver/whitelist', 'POST', {
      scopeType: scope.scopeType, scopeValue: scope.scopeValue
    })
  }
  pass('AI 全局开关关闭后非白名单被拦截')

  console.log(`\n全部通过：${passed} 组检查`)
}

main().catch(err => {
  console.error('\n冒烟测试失败：', err && err.message ? err.message : err)
  process.exit(1)
})
