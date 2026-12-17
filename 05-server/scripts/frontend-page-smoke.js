const path=require('path')
const root=path.join(__dirname,'..','..','01-miniprogram')
const storage={}
function setPath(obj,key,val){const parts=key.split('.');let cur=obj;for(let i=0;i<parts.length-1;i++){if(!cur[parts[i]])cur[parts[i]]={};cur=cur[parts[i]]}cur[parts[parts.length-1]]=val}
global.wx={
  getStorageSync:k=>storage[k]||'',setStorageSync:(k,v)=>{storage[k]=v},removeStorageSync:k=>{delete storage[k]},
  getWindowInfo:()=>({statusBarHeight:20}),getMenuButtonBoundingClientRect:()=>({bottom:64,top:20}),
  showToast:()=>{},showLoading:()=>{},hideLoading:()=>{},showModal:()=>{},navigateTo:()=>{},switchTab:()=>{},redirectTo:()=>{},navigateBack:()=>{},
  request(o){const opt={method:o.method||'GET',headers:o.header||{}};if(o.data!==undefined)opt.body=JSON.stringify(o.data);fetch(o.url,opt).then(async r=>o.success({statusCode:r.status,data:await r.json()})).catch(e=>o.fail({errMsg:e.message}))},
  login:o=>o.success({code:'x'}),chooseMedia:()=>{},getFileSystemManager:()=>({readFile(){},writeFile(){},unlinkSync(){}})
}
let app
global.App=o=>{app=o}
global.getApp=()=>app
global.getCurrentPages=()=>[]
let def
global.Page=o=>{def=o}
const cfg=require(path.join(root,'config/index'));cfg.USE_MOCK=false;cfg.AUTH_MODE='mock'
require(path.join(root,'app.js'))
function instantiate(opts,pagePath){
  const page=Object.assign({},opts)
  page.data=JSON.parse(JSON.stringify(opts.data||{}))
  page.route=pagePath
  page.setData=function(patch,cb){Object.keys(patch).forEach(k=>setPath(this.data,k,patch[k]));if(cb)cb()}
  page.getTabBar=()=>null
  return page
}
async function run(pagePath, options={}){
  def=null
  try{
    delete require.cache[require.resolve(path.join(root,pagePath))]
    require(path.join(root,pagePath))
    const p=instantiate(def,pagePath)
    global.getCurrentPages=()=>[p]
    if(p.onLoad) await p.onLoad(options)
    if(p.onShow) await p.onShow()
    console.log('OK',pagePath, p.data && (p.data.title||p.data.role||p.data.balanceText||''))
  }catch(e){console.error('FAIL',pagePath,e.stack||e)}
}
app.onLaunch()
app.whenReady().then(async()=>{
  console.log('USER',app.globalData.userInfo.nickname,app.globalData.role)
  const pages=[
    ['pages/index/index.js'],['pages/course/list.js'],['pages/course/detail.js',{id:101}],['pages/video/play.js',{id:202}],
    ['pages/class/list.js'],['pages/class/detail.js',{id:501}],['pages/homework/list.js'],['pages/homework/detail.js',{id:601}],
    ['pages/homework/submit.js',{id:601}],['pages/my/index.js'],['pages/my/history.js'],['pages/my/purchases.js'],
    ['pages/plan/plan.js'],['pages/time/time.js'],['pages/vip/vip.js'],['pages/my/login-code.js'],['pages/my/account.js']
  ]
  for(const [p,o] of pages) await run(p,o||{})
  // teacher
  await app.setRole('teacher',true)
  console.log('USER',app.globalData.userInfo.nickname,app.globalData.role)
  for(const [p,o] of [['pages/index/index.js'],['pages/teacher/videos.js'],['pages/teacher/upload.js'],['pages/teacher/homework-edit.js'],['pages/teacher/submissions.js',{homeworkId:601}],['pages/class/list.js'],['pages/class/create.js'],['pages/class/detail.js',{id:501}]]) await run(p,o||{})
  // admin
  await app.setRole('admin',true)
  console.log('USER',app.globalData.userInfo.nickname,app.globalData.role)
  for(const [p,o] of [['pages/index/index.js'],['pages/admin/review.js'],['pages/class/list.js']]) await run(p,o||{})
  process.exit(0)
}).catch(e=>{console.error('BOOT FAIL',e);process.exit(1)})
