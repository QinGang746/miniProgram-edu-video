/* eslint-disable no-console */
// 校验 demo 数据可登录、可查询、可提交/批改，并覆盖 demo 老师/学生/管理员。
const assert = require('assert')
const db = require('../src/db')

const BASE = process.env.API_BASE || 'http://127.0.0.1:3100/api'
const tokens = {}
let passed = 0
const failures = []

async function request(who, path, options = {}) {
  const headers = { ...(options.headers || {}) }
  if (who && tokens[who]) headers.Authorization = `Bearer ${tokens[who]}`
  const response = await fetch(BASE + path, { ...options, headers })
  let body
  try { body = await response.json() } catch (err) { body = { code: response.status, msg: 'non-json' } }
  return { http: response.status, ...body }
}
async function json(who, path, method, data) {
  return request(who, path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data)
  })
}
async function loginOpenid(key, openid) {
  const result = await json(null, '/auth/dev-login', 'POST', { openid })
  assert.strictEqual(result.code, 0, `login ${openid}: ${result.msg}`)
  tokens[key] = result.data.token
  return result.data.user
}
async function test(name, fn) {
  try { await fn(); passed += 1; console.log(`  ✓ ${name}`) }
  catch (err) { failures.push({ name, message: err.message }); console.log(`  ✗ ${name}: ${err.message}`) }
}

async function main() {
  console.log(`DEMO API: ${BASE}`)
  const counts = {
    users: Number((await db.one('SELECT COUNT(*) n FROM weChat_user')).n),
    courses: Number((await db.one('SELECT COUNT(*) n FROM weChat_course')).n),
    videos: Number((await db.one('SELECT COUNT(*) n FROM weChat_video')).n),
    classes: Number((await db.one('SELECT COUNT(*) n FROM weChat_class')).n),
    homework: Number((await db.one('SELECT COUNT(*) n FROM weChat_homework')).n)
  }
  console.log('DATA', JSON.stringify(counts))

  await test('demo 数据规模达到预期', async () => {
    assert.ok(counts.users >= 50)
    assert.ok(counts.courses >= 18)
    assert.ok(counts.videos >= 40)
    assert.ok(counts.classes >= 10)
    assert.ok(counts.homework >= 18)
  })

  const teacher = await loginOpenid('teacher', 'demo_teacher_1102')
  const teacherCn = await loginOpenid('teacherCn', 'demo_teacher_1101')
  const student = await loginOpenid('student', 'demo_student_1026')
  await loginOpenid('admin', 'dev_admin')

  await test('demo 老师资料与任教年级', async () => {
    assert.strictEqual(teacher.role, 2)
    assert.strictEqual(teacher.auditStatus, 2)
    const grades = await request('teacher', '/teacher/grades')
    assert.strictEqual(grades.code, 0)
    assert.ok(grades.data.includes(1) && grades.data.includes(8))
  })

  await test('demo 老师课程、视频、统计、班级', async () => {
    const courses = await request('teacher', '/teacher/courses')
    assert.strictEqual(courses.code, 0)
    assert.ok(courses.data.some(c => c.title.includes('分数初级') || c.title.includes('一次函数')))
    const videos = await request('teacher', '/teacher/videos')
    assert.strictEqual(videos.code, 0)
    assert.ok(videos.data.length >= 5)
    assert.ok(videos.data.some(v => v.accessType === 1))
    const stats = await request('teacher', '/teacher/stats')
    assert.strictEqual(stats.code, 0)
    assert.ok(stats.data.videoCount >= 5 && stats.data.classCount >= 1)
    const classes = await request('teacher', '/classes')
    assert.strictEqual(classes.code, 0)
    const demoClass = classes.data.find(c => c.name.includes('五年级数学提高班'))
    assert.ok(demoClass, 'demo 老师没有五年级数学提高班')
    const detail = await request('teacher', `/classes/${demoClass.id}`)
    assert.strictEqual(detail.code, 0)
    assert.strictEqual(detail.data.inviteCode, 'DEMO02')
  })

  await test('demo 学生班级、作业、视频列表', async () => {
    const classes = await request('student', '/classes')
    assert.strictEqual(classes.code, 0)
    assert.ok(classes.data.some(c => c.name.includes('语文启蒙')))
    const homework = await request('student', '/homework')
    assert.strictEqual(homework.code, 0)
    assert.ok(homework.data.list.length >= 1)
    const videos = await request('student', '/videos?grade=1')
    assert.strictEqual(videos.code, 0)
    assert.ok(videos.data.length >= 2)
    const vip = videos.data.find(v => v.accessType === 1)
    if (vip) {
      const detail = await request('student', `/videos/${vip.id}`)
      assert.strictEqual(detail.code, 0)
      assert.ok(detail.data.access)
    }
  })

  await test('demo 老师生成电脑上传码', async () => {
    const ticket = await json('teacher', '/upload/ticket', 'POST', {})
    assert.strictEqual(ticket.code, 0)
    assert.ok(/^\d{6}$/.test(ticket.data.code))
    assert.ok(ticket.data.expiresAt)
  })

  await test('demo 学生提交作业 → demo 老师批改', async () => {
    const classes = await request('teacherCn', '/classes')
    assert.strictEqual(classes.code, 0)
    const demoClass = classes.data.find(c => c.name.includes('一年级语文启蒙班'))
    assert.ok(demoClass, '找不到一年级语文启蒙班')
    const created = await json('teacherCn', '/homework', 'POST', {
      classId: demoClass.id,
      subjectId: 1,
      title: `demo 自动测试作业 ${Date.now()}`,
      content: '完成 demo 自动测试题，写清步骤。',
      deadline: '2099-12-31 23:59:59',
      status: 1
    })
    assert.strictEqual(created.code, 0, `创建作业失败 ${created.msg}`)
    const homeworkId = created.data.id
    const submit = await json('student', `/homework/${homeworkId}/submit`, 'POST', {
      content: 'demo 数据自动测试提交：完成练习并检查。'
    })
    assert.strictEqual(submit.code, 0, `提交失败 ${submit.msg}`)
    const submissions = await request('teacherCn', `/homework/${homeworkId}/submissions`)
    assert.strictEqual(submissions.code, 0)
    const mine = submissions.data.list.find(s => s.studentId === 1026)
    assert.ok(mine, '批改列表中没有刚提交的记录')
    const grade = await json('teacherCn', `/homework/submissions/${mine.id}/grade`, 'POST', {
      score: 93, comment: 'demo 自动批改：步骤清晰。'
    })
    assert.strictEqual(grade.code, 0)
    assert.strictEqual(grade.data.score, 93)
  })
  await test('管理员可查看 demo 老师列表与平台统计', async () => {
    const teachers = await request('admin', '/admin/teachers?status=2')
    assert.strictEqual(teachers.code, 0)
    assert.ok(teachers.data.list.some(t => t.nickname === '钱数学'))
    const stats = await request('admin', '/admin/stats')
    assert.strictEqual(stats.code, 0)
    assert.ok(stats.data.userCount >= 50)
  })

  await db.pool.end()
  console.log(`\ndemo 检查：通过 ${passed} 组，失败 ${failures.length} 组`)
  if (failures.length) {
    failures.forEach(f => console.log(`  - ${f.name}: ${f.message}`))
    process.exit(1)
  }
}

main().catch(async err => {
  console.error('DEMO CHECK FAILED:', err && err.stack ? err.stack : err)
  try { await db.pool.end() } catch (_) { /* ignore */ }
  process.exit(1)
})
