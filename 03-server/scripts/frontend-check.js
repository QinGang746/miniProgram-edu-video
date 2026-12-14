const path=require('path'),fs=require('fs'),os=require('os')
const root=path.join(__dirname,'..','..','02-miniprogram')
const storage={},tmp=path.join(os.tmpdir(),'mp-real-test')
fs.rmSync(tmp,{recursive:true,force:true});fs.mkdirSync(tmp,{recursive:true})
function setPath(o,k,v){const p=k.split('.');let c=o;for(let i=0;i<p.length-1;i++){c[p[i]]=c[p[i]]||{};c=c[p[i]]}c[p[p.length-1]]=v}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
let tokenLog=''
global.wx={
 env:{USER_DATA_PATH:tmp},
 getStorageSync:k=>storage[k]||'',setStorageSync:(k,v)=>{storage[k]=v},removeStorageSync:k=>{delete storage[k]},
 getWindowInfo:()=>({statusBarHeight:20}),getMenuButtonBoundingClientRect:()=>({bottom:64,top:20}),
 showToast:o=>{},showLoading:()=>{},hideLoading:()=>{},showModal:o=>{if(o.success)setTimeout(()=>o.success({confirm:true,cancel:false}),10)},
 navigateTo:()=>{},switchTab:()=>{},redirectTo:()=>{},navigateBack:()=>{},
 request(o){const opt={method:o.method||'GET',headers:o.header||{}};if(o.data!==undefined)opt.body=JSON.stringify(o.data);fetch(o.url,opt).then(async r=>o.success({statusCode:r.status,data:await r.json()})).catch(e=>o.fail({errMsg:e.message}))},
 uploadFile(o){const buf=fs.readFileSync(o.filePath);const fd=new FormData();Object.keys(o.formData||{}).forEach(k=>fd.append(k,o.formData[k]));fd.append(o.name||'file',new Blob([buf]),path.basename(o.filePath));fetch(o.url,{method:'POST',headers:o.header||{},body:fd}).then(async r=>{const txt=await r.text();o.success({statusCode:r.status,data:txt})}).catch(e=>o.fail({errMsg:e.message}))},
 getFileSystemManager(){return{readFile(o){try{const b=fs.readFileSync(o.filePath);const pos=o.position||0;const len=o.length==null?b.length-pos:o.length;const ab=b.buffer.slice(b.byteOffset+pos,b.byteOffset+pos+len);o.success({data:ab})}catch(e){o.fail(e)}},writeFile(o){try{fs.writeFileSync(o.filePath,Buffer.from(o.data));o.success({})}catch(e){o.fail(e)}},unlinkSync(p){try{fs.unlinkSync(p)}catch(e){}}}},
 login:o=>o.success({code:'x'})
}
let app,def
global.App=o=>app=o;global.getApp=()=>app;global.getCurrentPages=()=>[];global.Page=o=>def=o
const cfg=require(path.join(root,'config/index'));cfg.USE_MOCK=false;cfg.AUTH_MODE='mock';require(path.join(root,'app.js'))
function inst(opts){const o=Object.assign({},opts);o.data=JSON.parse(JSON.stringify(opts.data||{}));o.setData=function(x,cb){Object.keys(x).forEach(k=>setPath(this.data,k,x[k]));if(cb)cb()};o.getTabBar=()=>null;return o}
async function page(p,opts={}){def=null;delete require.cache[require.resolve(path.join(root,p))];require(path.join(root,p));const o=inst(def);o.route=p;global.getCurrentPages=()=>[o];if(o.onLoad)await o.onLoad(opts);if(o.onShow)await o.onShow();return o}
async function api(p,opt={}){const t=storage.apiToken;const h={...(opt.headers||{})};if(t)h.Authorization='Bearer '+t;const r=await fetch('http://127.0.0.1:3100/api'+p,{...opt,headers:h});return r.json()}
;(async()=>{
 app.onLaunch();await app.whenReady();console.log('student',app.globalData.userInfo.nickname)
 // 1 homework submit
 let p=await page('pages/homework/submit.js',{id:601});p.setData({content:'真实联调作业提交'});p.submit();await sleep(1000)
 let r=await api('/homework/601');console.log('homework',r.code,r.data.mySubmission&&r.data.mySubmission.content)
 // 2 time task
 const b0=(await api('/time/account')).data.balanceSeconds;p=await page('pages/time/time.js');p.claimRemote(1);await sleep(1000);const b1=(await api('/time/account')).data.balanceSeconds;console.log('time',b0,'->',b1)
 // 3 plan
 p=await page('pages/plan/plan.js');p.setData({targetScore:'97',targetDate:'2027-09-01',dailyMinutes:45,weeklyVideos:6,subjectIndex:0});p.save();await sleep(1000);r=await api('/study-plan');console.log('plan',r.code,r.data.plan&&r.data.plan.targetScore)
 // 4 AI
 p=await page('pages/ai/solve.js');p.setData({inputText:'一次函数怎么画图'});p.send();await sleep(1000);console.log('ai',p.data.messages.length,p.data.thinking)
 // 5 video session
 p=await page('pages/video/play.js',{id:202});const t0=(await api('/time/account')).data.balanceSeconds;p.togglePlay();await sleep(6200);const t1=(await api('/time/account')).data.balanceSeconds;console.log('video time',t0,'->',t1,'current',p.data.currentText);p.togglePlay();await sleep(500)
 // 6 class join DEMO05
 p=await page('pages/class/join.js');p.setData({code:'DEMO05'});p.join();await sleep(1200);r=await api('/classes');console.log('join',r.data.some(c=>c.name.includes('物理')))
 // 7 my grade
 p=await page('pages/my/index.js');p.onGradeChange({detail:{value:2}});await sleep(1200);r=await api('/user/me');console.log('grade',r.data.user.grade)
 // 7b VIP purchase
 p=await page('pages/vip/vip.js');console.log('vip plans',p.data.plans.length);p.buy();await sleep(1500);r=await api('/user/me');console.log('vip',r.data.user.vipExpireAt)
 // 7c unlock series
 p=await page('pages/video/play.js',{id:3003});console.log('unlock before',p.data.locked);p.buyUnlock();await sleep(1500);r=await api('/videos/3003/access');console.log('unlock after',r.data.locked,r.data.reason)
 // 8 teacher grade
 await app.setRole('teacher',true);console.log('teacher',app.globalData.userInfo.nickname)
 p=await page('pages/teacher/submissions.js',{homeworkId:601});console.log('subs',p.data.list.length,p.data.list.map(x=>x.id+':'+x.status).join(','));if(p.data.list.length){p.setData({gradeIndex:0,gradeScore:'95',gradeComment:'真实联调批改'});p.submitGrade();await sleep(1200)}
 r=await api('/homework/601/submissions');console.log('grade save',r.data.list.map(x=>x.studentId+':'+x.score).join(','))
 // 9 class create
 p=await page('pages/class/create.js');p.setData({name:'真实联调测试班'});p.create();await sleep(1200);r=await api('/classes');console.log('class create',r.data.some(c=>c.name==='真实联调测试班'))
 // 10 homework create
 p=await page('pages/teacher/homework-edit.js');p.setData({title:'真实联调作业',content:'完成真实接口作业'});p.publish();await sleep(1200);r=await api('/homework');console.log('homework create',r.data.list.some(h=>h.title==='真实联调作业'))
 // 11 teacher upload
 const file=path.join(tmp,'sample.mp4');fs.writeFileSync(file,Buffer.alloc(1000,3))
 p=await page('pages/teacher/upload.js');p.setData({filePath:file,fileName:'sample.mp4',fileSize:1000,title:'真实联调上传视频',accessIndex:0,courseIndex:0});await p.startRealUpload();await p.publishReal();await sleep(1200);r=await api('/teacher/videos');console.log('upload',r.data.some(v=>v.title==='真实联调上传视频'))
 // 12 admin review/feature
 await app.setRole('admin',true);console.log('admin',app.globalData.userInfo.nickname)
 p=await page('pages/admin/review.js');const pend=p.data.allTeachers.find(t=>t.status===1&&t.id===3)||p.data.allTeachers.find(t=>t.status===1);if(pend){p.approve({currentTarget:{dataset:{id:pend.id}}});await sleep(1200)}r=await api('/admin/teachers?pageSize=50');console.log('audit',pend&&pend.id,(r.data.list.find(t=>t.id===(pend&&pend.id))||{}).auditStatus)
 p=await page('pages/admin/features.js');const key=p.data.activeKey,cur=p.data.flags.find(f=>f.key===key);p.toggleFlag({currentTarget:{dataset:{key}},detail:{value:!cur.enabled}});await sleep(1200);r=await api('/admin/features');console.log('flag',r.data.find(f=>f.key===key).enabled)
 process.exit(0)
})().catch(e=>{console.error('FAIL',e.stack||e);process.exit(1)})
