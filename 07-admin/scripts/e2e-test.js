/* eslint-disable no-console */
const assert = require('node:assert');
const path = require('node:path');

const API = 'http://127.0.0.1:3100/api';
const ADMIN = 'http://127.0.0.1:3200/admin';
const results = [];
function test(name, fn) {
  return Promise.resolve().then(fn).then(() => { results.push({ name, pass: true }); console.log('  ✓', name); })
    .catch(err => { results.push({ name, pass: false, err: err.message }); console.log('  ✗', name, '=>', err.message); });
}
async function jfetch(url, opts = {}) {
  const res = await fetch(url, opts);
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  return { status: res.status, body, headers: res.headers };
}
async function devLogin(payload) {
  const r = await jfetch(`${API}/auth/dev-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  assert.equal(r.body.code, 0, 'dev-login failed');
  return { token: r.body.data.token, user: r.body.data.user };
}
async function apiWithToken(token, url, opts = {}) {
  const headers = { ...(opts.headers || {}), Authorization: `Bearer ${token}` };
  if (opts.body && typeof opts.body !== 'string' && !(opts.body instanceof FormData)) { headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(opts.body); }
  const r = await jfetch(`${API}${url}`, { ...opts, headers });
  return r;
}
async function getCode(token) {
  const r = await apiWithToken(token, '/auth/login-code');
  assert.equal(r.body.code, 0, 'login-code failed ' + JSON.stringify(r.body));
  return r.body.data;
}
async function nextLogin(account, code) {
  const r = await jfetch(`${ADMIN}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ account, code }) });
  const setCookie = r.headers.get('set-cookie') || '';
  const m = setCookie.match(/wechat_edu_session=([^;]+)/);
  return { ...r, cookie: m ? `wechat_edu_session=${m[1]}` : '' };
}
async function adminFetch(cookie, pathname, opts = {}) {
  const headers = { ...(opts.headers || {}), ...(cookie ? { Cookie: cookie } : {}) };
  if (opts.body && typeof opts.body !== 'string' && !(opts.body instanceof FormData)) { headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(opts.body); }
  return jfetch(`${ADMIN}${pathname}`, { ...opts, headers });
}

(async () => {
  console.log('等待服务启动...');
  for (let i = 0; i < 30; i++) {
    try {
      const h = await fetch('http://127.0.0.1:3100/api/health');
      const a = await fetch('http://127.0.0.1:3200/admin/login');
      if (h.ok && a.ok) break;
    } catch {}
    await new Promise(r => setTimeout(r, 500));
  }

  const student = await devLogin({ role: 'student' });
  const teacher = await devLogin({ role: 'teacher' });
  const admin = await devLogin({ role: 'admin' });

  await test('Express /api/auth/login-code 返回 6 位验证码与刷新信息', async () => {
    const c = await getCode(student.token);
    assert.match(c.code, /^\d{6}$/);
    assert.equal(c.refreshMinutes, 10);
    assert.ok(c.remainingSeconds > 0 && c.remainingSeconds <= 600);
  });

  await test('两端验证码算法一致（固定向量）', async () => {
    process.env.LOGIN_CODE_SECRET = require('fs').readFileSync(path.join(__dirname, '..', '..', '05-server', '.env'), 'utf8').match(/^LOGIN_CODE_SECRET=(.*)$/m)[1].trim();
    const ts = require('../lib/auth/loginCode.ts');
    // 用当前时间戳对比 Express 接口返回与 Next computeLoginCode 结果
    const c = await getCode(student.token);
    const now = Date.now();
    // 允许跨越十秒边界重试一次
    const local = (await import('node:fs')).existsSync ? null : null;
    const { execFileSync } = require('node:child_process');
    const out = execFileSync(process.execPath, ['-e', `const {computeLoginCode}=require('./lib/auth/loginCode.ts'); console.log(computeLoginCode(${student.user.id}, ${now}).code)`], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }).trim();
    const c2 = await getCode(student.token);
    assert.ok(c.code === out || c2.code === out, `Express=${c.code}/${c2.code} Next=${out}`);
  });

  await test('未登录访问 Next /api/auth/me 返回 401', async () => {
    const r = await adminFetch('', '/api/auth/me');
    assert.equal(r.status, 401);
  });

  await test('未登录访问受保护页面跳转登录页', async () => {
    const res = await fetch(`${ADMIN}/courses`, { redirect: 'manual' });
    assert.ok([302, 303, 307, 308].includes(res.status), 'status=' + res.status);
    assert.equal(res.headers.get('location'), '/admin/login');
  });

  await test('学生用户名 u1 + 验证码登录后台成功', async () => {
    const code = await getCode(student.token);
    const r = await nextLogin(`u${student.user.id}`, code.code);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.cookie, 'no cookie');
    assert.equal(r.body.user.id, student.user.id);
    assert.equal(r.body.user.roleKey, 'student');
    assert.equal(r.body.user.username, `u${student.user.id}`);
  });

  await test('学生登录后 /api/auth/me 返回用户信息', async () => {
    const code = await getCode(student.token);
    const login = await nextLogin(`u${student.user.id}`, code.code);
    const me = await adminFetch(login.cookie, '/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.user.id, student.user.id);
  });

  await test('学生通过 BFF 访问业务接口成功，访问老师写接口被拒', async () => {
    const code = await getCode(student.token);
    const login = await nextLogin(`u${student.user.id}`, code.code);
    const list = await adminFetch(login.cookie, '/api/backend/videos?limit=3');
    assert.equal(list.status, 200);
    assert.equal(list.body.code, 0);
    assert.ok(Array.isArray(list.body.data));
    const denied = await adminFetch(login.cookie, '/api/backend/courses', { method: 'POST', body: { subjectId: 2, grade: 8, title: 'should fail' } });
    assert.equal(denied.status, 403);
  });

  await test('错误验证码登录失败且返回统一提示', async () => {
    const r = await nextLogin(`u${student.user.id}`, '000000');
    if (r.status === 200 && r.body && r.body.user) {
      // 极小概率真实 code 就是 000000，用 111111 重试
      const r2 = await nextLogin(`u${student.user.id}`, '111111');
      assert.notEqual(r2.status, 200);
    } else {
      assert.ok([400, 423, 429].includes(r.status));
      assert.ok(/账号或验证码错误|失败次数/.test(r.body.error || ''));
    }
  });

  await test('不存在账号不暴露是否存在（统一错误）', async () => {
    const r = await nextLogin('u99999999', '123456');
    assert.ok([400, 409, 423, 429].includes(r.status));
    assert.equal(r.body.error, '账号或验证码错误');
  });

  await test('手机号重复绑定：同一手机号 + 不同账号验证码分别登录对应账号', async () => {
    const phone = '13800138000';
    const sUpd = await apiWithToken(student.token, '/user/me', { method: 'PUT', body: { phone } });
    assert.equal(sUpd.body.code, 0, JSON.stringify(sUpd.body));
    const tUpd = await apiWithToken(teacher.token, '/user/me', { method: 'PUT', body: { phone } });
    assert.equal(tUpd.body.code, 0, JSON.stringify(tUpd.body));
    const sCode = await getCode(student.token);
    const tCode = await getCode(teacher.token);
    const rS = await nextLogin(phone, sCode.code);
    assert.equal(rS.status, 200, 'student phone login ' + JSON.stringify(rS.body));
    assert.equal(rS.body.user.id, student.user.id);
    const rT = await nextLogin(phone, tCode.code);
    assert.equal(rT.status, 200, 'teacher phone login ' + JSON.stringify(rT.body));
    assert.equal(rT.body.user.id, teacher.user.id);
    // 清理
    await apiWithToken(student.token, '/user/me', { method: 'PUT', body: { phone: '' } });
    await apiWithToken(teacher.token, '/user/me', { method: 'PUT', body: { phone: '' } });
  });

  await test('老师用户名 + 验证码登录成功', async () => {
    const code = await getCode(teacher.token);
    const r = await nextLogin(`u${teacher.user.id}`, code.code);
    assert.equal(r.status, 200);
    assert.equal(r.body.user.id, teacher.user.id);
    assert.equal(r.body.user.roleKey, 'teacher');
  });

  await test('管理员登录后访问用户管理接口 /admin/users 成功且含统计', async () => {
    const code = await getCode(admin.token);
    const r = await nextLogin(`u${admin.user.id}`, code.code);
    assert.equal(r.status, 200);
    assert.equal(r.body.user.role, 9);
    const users = await adminFetch(r.cookie, '/api/backend/admin/users?page=1&pageSize=5');
    assert.equal(users.status, 200);
    assert.equal(users.body.code, 0);
    assert.ok(Array.isArray(users.body.data.list));
    assert.ok(users.body.data.stats && users.body.data.stats.userCount >= 5);
    const me = await adminFetch(r.cookie, '/api/auth/me');
    assert.equal(me.body.user.roleKey, 'admin');
  });

  await test('非法手机号格式拒绝保存', async () => {
    const r = await apiWithToken(student.token, '/user/me', { method: 'PUT', body: { phone: '12345' } });
    assert.notEqual(r.body.code, 0);
  });

  await test('用户名不可通过资料接口修改', async () => {
    const before = (await apiWithToken(student.token, '/user/me')).body.data.user.username;
    await apiWithToken(student.token, '/user/me', { method: 'PUT', body: { username: 'hacker', nickname: '林小满' } });
    const after = (await apiWithToken(student.token, '/user/me')).body.data.user.username;
    assert.equal(after, before);
  });

  await test('退出登录后会话失效', async () => {
    const code = await getCode(student.token);
    const r = await nextLogin(`u${student.user.id}`, code.code);
    const out = await adminFetch(r.cookie, '/api/auth/logout', { method: 'POST' });
    assert.equal(out.status, 200);
    const me = await adminFetch(r.cookie, '/api/auth/me');
    assert.equal(me.status, 401);
  });

  const failed = results.filter(r => !r.pass);
  console.log(`\n后台系统 E2E：共 ${results.length} 项，通过 ${results.length - failed.length}，失败 ${failed.length}`);
  process.exit(failed.length ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
