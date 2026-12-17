/* eslint-disable no-console */
// H5 网页版模式切换自动化检查：本地静态代理 + Chrome Headless CDP
const http = require('http')
const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')
const os = require('os')

const WEB_DIR = path.join(__dirname, '..', '..', '02-web', 'h5')
const API_HOST = '127.0.0.1'
const API_PORT = 3100
const PORT = 3201
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const WEB_KEY = 'modeTestKey2026'

const results = []
function record(group, name, pass, detail) {
  results.push({ group, name, pass: !!pass, detail: detail === undefined ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail)) })
  console.log(`${pass ? '  ✓' : '  ✗'} [${group}] ${name}${pass ? '' : ' => ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`)
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

function createProxy() {
  return http.createServer((req, res) => {
    if (req.url.startsWith('/api/') || req.url.startsWith('/static/')) {
      const proxyReq = http.request({ host: API_HOST, port: API_PORT, path: req.url, method: req.method, headers: req.headers }, pres => {
        res.writeHead(pres.statusCode, pres.headers)
        pres.pipe(res)
      })
      proxyReq.on('error', err => { res.writeHead(502); res.end(String(err.message)) })
      req.pipe(proxyReq)
      return
    }
    const urlPath = req.url.split('?')[0]
    const file = urlPath === '/' ? 'index.html' : urlPath.replace(/^\//, '')
    const full = path.join(WEB_DIR, file)
    if (!full.startsWith(WEB_DIR) || !fs.existsSync(full)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(fs.readFileSync(path.join(WEB_DIR, 'index.html')))
      return
    }
    const ext = path.extname(full)
    const type = ext === '.js' ? 'application/javascript; charset=utf-8' : ext === '.css' ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8'
    res.writeHead(200, { 'Content-Type': type })
    res.end(fs.readFileSync(full))
  })
}

function apiLogin(role) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ key: WEB_KEY, role })
    const req = http.request({ host: '127.0.0.1', port: PORT, path: '/api/auth/web-login', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, res => {
      let data = ''
      res.on('data', c => { data += c })
      res.on('end', () => {
        try { const json = JSON.parse(data); if (json.code !== 0) reject(new Error(data)); else resolve(json.data) } catch (e) { reject(e) }
      })
    })
    req.on('error', reject)
    req.end(body)
  })
}

async function main() {
  const server = createProxy()
  await new Promise(r => server.listen(PORT, '127.0.0.1', r))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'h5-mode-chrome-'))
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=9223',
    '--user-data-dir=' + userDataDir, '--window-size=1280,900', 'about:blank'
  ], { stdio: 'ignore' })

  let target = null
  for (let i = 0; i < 40; i += 1) {
    await sleep(250)
    try {
      const list = await (await fetch('http://127.0.0.1:9223/json/list')).json()
      target = list.find(t => t.type === 'page')
      if (target) break
    } catch (e) { /* retry */ }
  }
  if (!target) throw new Error('Chrome CDP not ready')

  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
  let seq = 0
  const pending = new Map()
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result)
    }
  }
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++seq
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async function evalJs(expression) {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails))
    return res.result.value
  }
  async function goto(url) {
    await send('Page.navigate', { url })
    await sleep(900)
  }
  async function setSession(role, mode) {
    const data = await apiLogin(role)
    await evalJs(`localStorage.clear(); localStorage.setItem('qg_web_token', ${JSON.stringify(data.token)}); localStorage.setItem('qg_web_user', ${JSON.stringify(JSON.stringify(data.user))}); localStorage.setItem('qg_web_view_mode', ${JSON.stringify(mode || '')});`)
    await goto('about:blank')
  }
  async function bodyText() { return await evalJs('document.body.innerText') }
  async function clickMode(mode) {
    await evalJs(`(() => { const el = document.querySelector('[data-mode="${mode}"]'); if (el) el.click(); })()`)
    await sleep(700)
  }
  async function setModeAndGo(mode, hash) {
    await evalJs(`localStorage.setItem('qg_web_view_mode', ${JSON.stringify(mode)})`)
    await goto('about:blank')
    await goto('http://127.0.0.1:' + PORT + '/#' + hash)
  }

  await send('Page.enable')
  await send('Runtime.enable')

  // ---------- 老师 ----------
  await goto('http://127.0.0.1:' + PORT + '/')
  await setSession('teacher', 'work')
  await goto('http://127.0.0.1:' + PORT + '/#/home')
  let text = await bodyText()
  record('H5-老师', '默认老师模式首页显示老师工作台', text.includes('老师模式') && text.includes('我的视频') && text.includes('待批改'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/me')
  text = await bodyText()
  record('H5-老师', '我的页显示模式切换（学习/老师）', text.includes('学习模式') && text.includes('老师模式') && !text.includes('管理员模式'), text.slice(0, 120))
  await clickMode('study')
  record('H5-老师', '点击切换到学习模式', (await bodyText()).includes('学习模式') && (await evalJs(`localStorage.getItem('qg_web_view_mode')`)) === 'study')
  await goto('http://127.0.0.1:' + PORT + '/#/home')
  text = await bodyText()
  record('H5-老师', '学习模式首页展示学生视角', text.includes('学习模式') && text.includes('我的班级') && text.includes('当前年级'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/classes')
  text = await bodyText()
  record('H5-老师', '学习模式班级页无创建班级入口', !text.includes('创建班级'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/homework')
  text = await bodyText()
  record('H5-老师', '学习模式作业页无布置作业入口', !text.includes('布置作业'), text.slice(0, 120))
  await setModeAndGo('work', '/classes')
  text = await bodyText()
  record('H5-老师', '老师模式班级页显示创建班级', text.includes('创建班级'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/homework')
  text = await bodyText()
  record('H5-老师', '老师模式作业页显示布置作业', text.includes('布置作业'), text.slice(0, 120))

  // ---------- 管理员 ----------
  await setSession('admin', 'manage')
  await goto('http://127.0.0.1:' + PORT + '/#/home')
  text = await bodyText()
  record('H5-管理员', '管理员模式首页显示平台统计', text.includes('管理员模式') && text.includes('入驻老师') && text.includes('待审核老师'), text.slice(0, 120))
  record('H5-管理员', '管理员模式顶部导航有管理入口', text.includes('管理'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/me')
  text = await bodyText()
  record('H5-管理员', '我的页显示三个模式', text.includes('学习模式') && text.includes('老师模式') && text.includes('管理员模式'), text.slice(0, 120))
  record('H5-管理员', '管理员模式我的页显示管理后台按钮', text.includes('管理后台'), text.slice(0, 120))
  await setModeAndGo('teacher', '/home')
  text = await bodyText()
  record('H5-管理员-老师模式', '首页显示老师工作台与老师模式', text.includes('老师模式') && text.includes('我的视频') && text.includes('待批改'), text.slice(0, 120))
  record('H5-管理员-老师模式', '顶部导航不再显示管理入口', !/管理\n|管理\s*我的/.test(text), text.slice(0, 160))
  await goto('http://127.0.0.1:' + PORT + '/#/classes')
  text = await bodyText()
  record('H5-管理员-老师模式', '班级页显示创建班级', text.includes('创建班级') && text.includes('管理你的班级'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/homework')
  text = await bodyText()
  record('H5-管理员-老师模式', '作业页显示布置作业', text.includes('布置作业'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/admin')
  await sleep(500)
  record('H5-管理员-老师模式', '直接访问 #/admin 被重定向回首页', !(await evalJs('location.hash')).includes('/admin'), await evalJs('location.hash'))
  await setModeAndGo('study', '/home')
  text = await bodyText()
  record('H5-管理员-学习模式', '首页展示学生视角', text.includes('学习模式') && text.includes('当前年级') && text.includes('我的班级'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/me')
  text = await bodyText()
  record('H5-管理员-学习模式', '我的页无管理后台与上传入口', !text.includes('管理后台') && !text.includes('电脑上传视频'), text.slice(0, 160))
  await goto('http://127.0.0.1:' + PORT + '/#/classes')
  text = await bodyText()
  record('H5-管理员-学习模式', '班级页无创建/加入入口', !text.includes('创建班级') && !text.includes('加入班级'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/admin')
  await sleep(500)
  record('H5-管理员-学习模式', '直接访问 #/admin 被拦截重定向', !(await evalJs('location.hash')).includes('/admin'), await evalJs('location.hash'))

  // ---------- 学生 ----------
  await setSession('student', 'study')
  await goto('http://127.0.0.1:' + PORT + '/#/home')
  text = await bodyText()
  record('H5-学生', '学生首页显示学习视角', text.includes('学习模式') && text.includes('当前年级'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/me')
  text = await bodyText()
  record('H5-学生', '学生我的页无模式切换', !text.includes('点击切换') && !text.includes('管理员模式'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/classes')
  text = await bodyText()
  record('H5-学生', '学生班级页显示加入班级、无创建班级', text.includes('加入班级') && !text.includes('创建班级'), text.slice(0, 120))
  await goto('http://127.0.0.1:' + PORT + '/#/admin')
  await sleep(500)
  record('H5-学生', '学生直接访问 #/admin 被拦截', !(await evalJs('location.hash')).includes('/admin'), await evalJs('location.hash'))

  const failed = results.filter(r => !r.pass)
  console.log(`\nH5 模式检查：共 ${results.length} 项，通过 ${results.length - failed.length}，失败 ${failed.length}`)
  if (process.env.TEST_RESULT_JSON) fs.writeFileSync(process.env.TEST_RESULT_JSON, JSON.stringify({ results }, null, 2))
  try { ws.close() } catch (e) { /* ignore */ }
  try { chrome.kill() } catch (e) { /* ignore */ }
  server.close()
  try { fs.rmSync(userDataDir, { recursive: true, force: true }) } catch (e) { /* ignore */ }
  process.exit(failed.length ? 1 : 0)
}

main().catch(err => { console.error(err); process.exit(1) })
