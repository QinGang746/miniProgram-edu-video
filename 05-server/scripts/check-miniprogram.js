/* eslint-disable no-console */
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const root = path.join(__dirname, '..', '..', '01-miniprogram')
function walk(dir, arr = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) walk(full, arr)
    else arr.push(full)
  }
  return arr
}
const files = walk(root)
const jsFiles = files.filter(f => f.endsWith('.js'))
const jsonFiles = files.filter(f => f.endsWith('.json'))
const badJs = []
for (const f of jsFiles) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }) } catch (e) { badJs.push(f + ' :: ' + String(e.stderr || e.message).slice(0, 200)) }
}
console.log('JS files:', jsFiles.length, 'syntax failures:', badJs.length)
badJs.slice(0, 10).forEach(x => console.log('  FAIL', x))
const badJson = []
for (const f of jsonFiles) {
  try { JSON.parse(fs.readFileSync(f, 'utf8')) } catch (e) { badJson.push(f + ' :: ' + e.message) }
}
console.log('JSON files:', jsonFiles.length, 'parse failures:', badJson.length)
badJson.forEach(x => console.log('  FAIL', x))
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'))
const missing = []
for (const p of app.pages) {
  for (const ext of ['.js', '.wxml', '.json']) {
    if (!fs.existsSync(path.join(root, p + ext))) missing.push(p + ext)
  }
}
console.log('pages:', app.pages.length, 'missing page files:', missing.length)
missing.forEach(x => console.log('  MISSING', x))
// tabBar pages exist
for (const item of app.tabBar.list) {
  if (!app.pages.includes(item.pagePath)) console.log('  TAB NOT IN PAGES', item.pagePath)
}
// custom-tab-bar & cu-custom
console.log('custom-tab-bar exists:', fs.existsSync(path.join(root, 'custom-tab-bar/index.js')))
console.log('colorui cu-custom exists:', fs.existsSync(path.join(root, 'colorui/components/cu-custom.js')))
const total = files.reduce((s, f) => s + fs.statSync(f).size, 0)
console.log('total files:', files.length, 'total size KB:', (total / 1024).toFixed(1))
const big = files.map(f => ({ f: path.relative(root, f), size: fs.statSync(f).size })).sort((a, b) => b.size - a.size).slice(0, 8)
big.forEach(x => console.log('  big:', x.f, (x.size / 1024).toFixed(1) + 'KB'))
// config checks
const cfgText = fs.readFileSync(path.join(root, 'config/index.js'), 'utf8')
for (const [k, expected] of [['BASE_URL', 'https://www.qg1601.top/api'], ['AUTH_MODE', 'wx'], ['USE_MOCK', 'false'], ['SHOW_AI', 'false'], ['SHOW_FEATURE_SWITCH', 'false'], ['DEV_ROLE_SWITCH', 'false']]) {
  const m = cfgText.match(new RegExp(k + ":\\s*([^,\\n]+)"))
  const actual = m ? m[1].trim().replace(/^['"]|['"]$/g, '') : '(missing)'
  console.log('config', k, '=', actual, actual === expected ? 'OK' : 'MISMATCH expected ' + expected)
}
// suspicious dev references
const susp = []
for (const f of files.filter(x => /\.(js|json|wxml)$/.test(x))) {
  const t = fs.readFileSync(f, 'utf8')
  const hits = ['127.0.0.1', 'localhost', '192.168.', 'mockRole', 'dev-login']
  hits.forEach(h => { if (t.includes(h) && !f.includes('mock')) susp.push(path.relative(root, f) + ' :: ' + h) })
}
console.log('suspicious dev refs (excluding mock dir):', susp.length)
susp.slice(0, 20).forEach(x => console.log('  ', x))
