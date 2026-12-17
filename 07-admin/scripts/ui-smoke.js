/* eslint-disable no-console */
// 后台管理系统 UI 冒烟：Chrome Headless 打开登录页 → 登录 → 验证关键页面
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ADMIN = 'http://127.0.0.1:3200/admin';
const API = 'http://127.0.0.1:3100/api';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function record(name, pass, detail) { results.push({ name, pass }); console.log((pass ? '  ✓ ' : '  ✗ ') + name + (pass ? '' : ' => ' + JSON.stringify(detail))); }

async function devLoginAndCode(role) {
  const lr = await fetch(`${API}/auth/dev-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role }) });
  const lj = await lr.json();
  const cr = await fetch(`${API}/auth/login-code`, { headers: { Authorization: `Bearer ${lj.data.token}` } });
  const cj = await cr.json();
  return { username: lj.data.user.username, code: cj.data.code };
}

(async () => {
  for (let i = 0; i < 30; i++) {
    try {
      const [a, b] = await Promise.all([fetch(`${ADMIN}/login`), fetch(`${API}/health`)]);
      if (a.ok && b.ok) break;
    } catch {}
    await sleep(500);
  }
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-ui-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=9225', '--user-data-dir=' + userDataDir, '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' });
  let target = null;
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    try { const list = await (await fetch('http://127.0.0.1:9225/json/list')).json(); target = list.find(t => t.type === 'page'); if (target) break; } catch {}
  }
  if (!target) throw new Error('Chrome CDP not ready');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = new Map();
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  const evalJs = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
  async function goto(url) { await send('Page.navigate', { url }); await sleep(1200); }

  await send('Page.enable'); await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.clearBrowserCookies');

  async function loginViaUi(username, code) {
    await goto(`${ADMIN}/login`);
    const okForm = await evalJs(`!!document.querySelector('input[autocomplete="username"]')`);
    record(`登录页渲染（${username}）`, okForm);
    await evalJs(`document.querySelector('input[autocomplete="username"]').focus()`);
    await send('Input.insertText', { text: username });
    await sleep(200);
    await evalJs(`document.querySelector('input[autocomplete="one-time-code"]').focus()`);
    await send('Input.insertText', { text: code });
    await sleep(200);
    await evalJs(`document.querySelector('button[type="submit"]').click()`);
    await sleep(5000);
  }

  // 管理员 UI
  const admin = await devLoginAndCode('admin');
  await loginViaUi(admin.username, admin.code);
  let pathname = await evalJs('location.pathname');
  let text = await evalJs('document.body.innerText');
  record('管理员 UI 登录成功进入首页', pathname === '/admin' && text.includes('管理员模式') && text.includes('平台用户'), { pathname, text: text.slice(0, 200) });
  record('管理员首页显示管理菜单', text.includes('用户管理') && text.includes('老师审核') && text.includes('全部班级'));
  await goto(`${ADMIN}/users`);
  await sleep(800);
  text = await evalJs('document.body.innerText');
  record('用户管理页加载并展示用户列表/统计', text.includes('用户管理') && text.includes('用户总数') && text.includes('u1'), text.slice(0, 200));
  await goto(`${ADMIN}/me/login-code`);
  await sleep(800);
  const codeText = await evalJs('document.querySelector(".code-box")?.innerText || ""');
  record('登录验证码页显示 6 位验证码', /\d{3}\s*\d{3}/.test(codeText), codeText);
  await goto(`${ADMIN}/courses`);
  await sleep(800);
  text = await evalJs('document.body.innerText');
  record('课程中心页加载', text.includes('课程中心'), text.slice(0, 150));
  await goto(`${ADMIN}/review`);
  await sleep(800);
  text = await evalJs('document.body.innerText');
  record('老师审核页加载', text.includes('老师审核'), text.slice(0, 150));

  // 退出登录 -> 切换学生
  await evalJs(`fetch('/admin/api/auth/logout', { method: 'POST' })`).catch(() => {});
  await goto('about:blank');
  await send('Network.clearBrowserCookies');
  const student = await devLoginAndCode('student');
  await loginViaUi(student.username, student.code);
  pathname = await evalJs('location.pathname');
  text = await evalJs('document.body.innerText');
  record('学生 UI 登录成功进入学习首页', pathname === '/admin' && text.includes('学习模式') && (text.includes('我的班级') || text.includes('最新课程')), { pathname, text: text.slice(0, 200) });
  const hasAdminMenu = text.includes('用户管理');
  record('学生菜单不出现管理员功能', !hasAdminMenu);
  await goto(`${ADMIN}/users`);
  await sleep(800);
  const afterPath = await evalJs('location.pathname');
  text = await evalJs('document.body.innerText');
  record('学生访问用户管理被拦截', afterPath === '/admin/403' || text.includes('403') || text.includes('无权限'), { afterPath, text: text.slice(0, 150) });

  const failed = results.filter(r => !r.pass);
  console.log(`\n后台 UI 冒烟：共 ${results.length} 项，通过 ${results.length - failed.length}，失败 ${failed.length}`);
  try { ws.close(); } catch {}
  try { chrome.kill(); } catch {}
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  process.exit(failed.length ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
