/* eslint-disable no-console */
// 安全/边界回归：需先启动后端，并在干净 seed 数据上执行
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

async function expectCode(who, path, options, code, label) {
  const result = await request(who, path, options)
  assert.strictEqual(result.code, code, `${label}: expected ${code}, got ${result.code} ${result.msg}`)
  return result
}

async function test(name, fn) {
  try {
    await fn()
    passed += 1
    console.log(`  ✓ ${name}`)
  } catch (err) {
    failures.push({ name, message: err.message })
    console.log(`  ✗ ${name}: ${err.message}`)
  }
}

async function login(role) {
  const result = await json(null, '/auth/dev-login', 'POST', { role })
  assert.strictEqual(result.code, 0, `dev-login ${role}`)
  tokens[role] = result.data.token
  return result.data.user
}

async function createVideoFromUpload(title, accessType, price) {
  const fileSize = 1000
  const init = await json('teacher', '/upload/init', 'POST', {
    fileName: 'edge.mp4', fileSize, totalChunks: 1, chunkSize: 65536,
    subjectId: 2, courseId: 101, fileType: 'video'
  })
  assert.strictEqual(init.code, 0, `init ${title}`)
  const uploadId = init.data.uploadId
  const form = new FormData()
  form.append('uploadId', uploadId)
  form.append('index', '0')
  form.append('chunk', new Blob([Buffer.alloc(fileSize, 7)]), 'part')
  const chunk = await request('teacher', '/upload/chunk', { method: 'POST', body: form })
  assert.strictEqual(chunk.code, 0, `chunk ${title}`)
  const body = { uploadId, title, accessType }
  if (price !== undefined) body.price = price
  const complete = await json('teacher', '/upload/complete', 'POST', body)
  assert.strictEqual(complete.code, 0, `complete ${title}`)
  return { uploadId, videoId: complete.data.videoId, complete: complete.data }
}

async function main() {
  console.log(`EDGE API: ${BASE}`)
  const student = await login('student')
  const teacher = await login('teacher')
  await login('admin')

  await test('未登录访问受保护接口返回 401', async () => {
    await expectCode(null, '/user/me', {}, 401, 'no token')
  })

  await test('上传 token 不能调用业务接口', async () => {
    const ticket = await json('teacher', '/upload/ticket', 'POST', {})
    assert.strictEqual(ticket.code, 0)
    const redeem = await json(null, '/upload/ticket/redeem', 'POST', { code: ticket.data.code })
    assert.strictEqual(redeem.code, 0)
    const result = await fetch(`${BASE}/user/me`, {
      headers: { Authorization: `Bearer ${redeem.data.uploadToken}` }
    })
    assert.strictEqual(result.status, 401)
  })

  await test('学生不能创建课程', async () => {
    await expectCode('student', '/courses', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subjectId: 2, grade: 8, title: '越权课程' })
    }, 403, 'student create course')
  })

  await test('老师不能创建非任教年级班级', async () => {
    await expectCode('teacher', '/classes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '越权班级', grade: 1, subjectId: 2 })
    }, 403, 'teacher grade1 class')
  })

  await test('VIP 续费允许且权益不重复', async () => {
    const order = await json('student', '/orders', 'POST', { productId: 1001 })
    assert.strictEqual(order.code, 0)
    const pay = await json('student', `/orders/${order.data.orderNo}/pay`, 'POST')
    assert.strictEqual(pay.code, 0)
    const entitlements = await json('student', '/entitlements', 'GET')
    const vipRows = entitlements.data.filter(e => e.type === 1)
    assert.strictEqual(vipRows.length, 1, 'VIP 权益应只有一条')
  })

  await test('同一订单并发支付只支付一次', async () => {
    const order = await json('student', '/orders', 'POST', { productId: 1001 })
    assert.strictEqual(order.code, 0)
    const [a, b] = await Promise.all([
      json('student', `/orders/${order.data.orderNo}/pay`, 'POST'),
      json('student', `/orders/${order.data.orderNo}/pay`, 'POST')
    ])
    assert.strictEqual(a.code, 0)
    assert.strictEqual(b.code, 0)
    assert.strictEqual([a, b].filter(x => x.data && x.data.paid).length, 1)
  })

  await test('观看时长任务每日上限 3 次', async () => {
    for (let i = 0; i < 3; i += 1) {
      const result = await json('student', '/time/tasks/1/claim', 'POST')
      assert.strictEqual(result.code, 0, `claim ${i}`)
    }
    await expectCode('student', '/time/tasks/1/claim', { method: 'POST' }, 1001, 'claim 4')
  })

  await test('分片参数不一致时拒绝初始化', async () => {
    await expectCode('teacher', '/upload/init', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'x.mp4', fileSize: 1000, totalChunks: 2, chunkSize: 65536, subjectId: 2, fileType: 'video' })
    }, 1001, 'mismatch init')
  })

  await test('分片大小超限时拒绝上传', async () => {
    const init = await json('teacher', '/upload/init', 'POST', {
      fileName: 'x.mp4', fileSize: 1000, totalChunks: 1, chunkSize: 65536, subjectId: 2, fileType: 'video'
    })
    const form = new FormData()
    form.append('uploadId', init.data.uploadId)
    form.append('index', '0')
    form.append('chunk', new Blob([Buffer.alloc(2000)]), 'part')
    const result = await request('teacher', '/upload/chunk', { method: 'POST', body: form })
    assert.strictEqual(result.code, 2002, 'oversize chunk')
  })

  await test('上传完成幂等，同一 uploadId 只建一条视频', async () => {
    const created = await createVideoFromUpload('幂等测试视频', 0)
    assert.ok(created.videoId)
    const again = await json('teacher', '/upload/complete', 'POST', {
      uploadId: created.uploadId, title: '幂等测试视频', accessType: 0
    })
    assert.strictEqual(again.code, 0)
    assert.strictEqual(again.data.videoId, created.videoId)
    await expectCode('teacher', '/videos', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uploadId: created.uploadId, courseId: 101, title: '重复绑定', accessType: 0 })
    }, 1001, 'rebind')
    const count = await db.one('SELECT COUNT(*) AS total FROM weChat_video WHERE id = ?', [created.videoId])
    assert.strictEqual(Number(count.total), 1)
  })

  await test('草稿视频匿名不可见，作者可见', async () => {
    const created = await createVideoFromUpload('草稿可见性测试', 0)
    const saved = tokens.teacher
    delete tokens.teacher
    const anonymous = await request(null, `/videos/${created.videoId}`)
    tokens.teacher = saved
    assert.strictEqual(anonymous.code, 404)
    const owner = await request('teacher', `/videos/${created.videoId}`)
    assert.strictEqual(owner.code, 0)
  })

  await test('系列视频未传价格时不覆盖已有价格', async () => {
    const first = await createVideoFromUpload('价格保护 A', 2, 99)
    assert.ok(first.videoId)
    const second = await createVideoFromUpload('价格保护 B', 2)
    assert.ok(second.videoId)
    const product = await db.one('SELECT price FROM weChat_product WHERE type = 2 AND ref_id = 101')
    assert.strictEqual(Number(product.price), 99)
  })

  await test('图片分片合并并可直接访问', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
    const init = await json('teacher', '/upload/init', 'POST', {
      fileName: 'edge.png', fileSize: png.length, totalChunks: 1, chunkSize: 65536,
      subjectId: 2, fileType: 'image'
    })
    assert.strictEqual(init.code, 0)
    const form = new FormData()
    form.append('uploadId', init.data.uploadId)
    form.append('index', '0')
    form.append('chunk', new Blob([png]), 'part')
    const chunk = await request('teacher', '/upload/chunk', { method: 'POST', body: form })
    assert.strictEqual(chunk.code, 0)
    const complete = await json('teacher', '/upload/complete', 'POST', { uploadId: init.data.uploadId })
    assert.strictEqual(complete.code, 0)
    const fetched = await fetch(`http://127.0.0.1:3100${complete.data.relativeUrl}`)
    assert.strictEqual(fetched.status, 200)
    assert.ok((fetched.headers.get('content-type') || '').includes('image/png'))
  })

  await test('作业学科/关联课程校验', async () => {
    await expectCode('teacher', '/homework', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classId: 501, subjectId: 999999, title: '非法学科', content: 'x', status: 1 })
    }, 1001, 'invalid subject')
    await expectCode('teacher', '/homework', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classId: 501, subjectId: 2, courseId: 999999, title: '非法课程', content: 'x', status: 1 })
    }, 404, 'invalid course')
  })

  await test('AI 任务仅创建者可查看', async () => {
    const solved = await json('student', '/ai/solve', 'POST', { question: '测试题目' })
    assert.strictEqual(solved.code, 0)
    await expectCode('teacher', `/ai/tasks/${solved.data.taskId}`, {}, 403, 'other user task')
  })

  await test('课程下架后公开视频不可见，恢复后可见', async () => {
    await db.query('UPDATE weChat_course SET status = 0 WHERE id = 101')
    try {
      const anonymous = await request(null, '/videos/201')
      assert.strictEqual(anonymous.code, 404)
      const list = await request(null, '/videos?courseId=101')
      assert.strictEqual(list.code, 0)
      assert.ok(!list.data.some(v => v.courseId === 101))
    } finally {
      await db.query('UPDATE weChat_course SET status = 1 WHERE id = 101')
    }
  })

  await test('过期上传码拒绝且状态落为已过期', async () => {
    const ticket = await json('teacher', '/upload/ticket', 'POST', {})
    assert.strictEqual(ticket.code, 0)
    await db.query('UPDATE weChat_upload_ticket SET expires_at = ? WHERE code = ?', ['2020-01-01 00:00:00', ticket.data.code])
    const result = await json(null, '/upload/ticket/redeem', 'POST', { code: ticket.data.code })
    assert.strictEqual(result.code, 2001)
    const row = await db.one('SELECT status FROM weChat_upload_ticket WHERE code = ?', [ticket.data.code])
    assert.strictEqual(Number(row.status), 2)
  })

  await test('上传码连续错误触发限流', async () => {
    let last
    for (let i = 0; i < 11; i += 1) {
      last = await json(null, '/upload/ticket/redeem', 'POST', { code: String(900000 + i) })
    }
    assert.strictEqual(last.code, 1001, `last code ${last.code}`)
  })

  await db.pool.end()
  console.log(`\n边界检查：通过 ${passed} 组，失败 ${failures.length} 组`)
  if (failures.length) {
    failures.forEach(f => console.log(`  - ${f.name}: ${f.message}`))
    process.exit(1)
  }
  void student
}

main().catch(async err => {
  console.error('EDGE CHECK FAILED:', err && err.stack ? err.stack : err)
  try { await db.pool.end() } catch (_) { /* ignore */ }
  process.exit(1)
})
