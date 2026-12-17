# 06 · 微课学堂网页版（H5）

电脑/手机浏览器可直接访问的网页版，调用同一套 `05-server` API 和 `weChat_edu` 数据库。

```text
https://www.qg1601.top/
```

## 功能

- 网页访问码登录：学生 / 老师 / 管理员
- 首页：平台/老师/学生数据概览、最新课程、最新视频、班级、作业
- 课程：按年级、学科筛选；课程详情
- 视频：在线播放、VIP 阅读时长扣减、学习进度记录
- 班级：加入班级、老师创建班级、查看成员
- 作业：查看作业、学生提交、老师查看提交并批改
- 我的：阅读时长余额、时长任务领取、学习记录
- 管理后台：平台统计、功能开关（VIP/购买入口、AI）、老师审核

## 登录

网页版不使用 `wx.login`，使用独立访问码：

```text
POST /api/auth/web-login
{ "key": "访问码", "role": "student|teacher|admin" }
```

访问码配置在服务器：

```text
/usr/qgTest_miniProgram/weChat-edu-video/03-server/.env
WEB_LOGIN_KEY=...
```

修改访问码后重启：

```bash
pm2 restart wechat-edu-api --update-env
```

> 网页版访问码只用于电脑端体验和内部测试。不要把访问码发给无关人员；正式公开使用前应改为真实的 Web 登录/微信 OAuth，或限制访问来源。

## 文件

```text
02-web/h5/
├─ index.html
├─ app.js
├─ style.css
└─ README.md
```

无构建步骤，原生 HTML/CSS/JS。

## 部署

服务器目录：

```text
/usr/qgTest_miniProgram/weChat-edu-video/06-web-h5
```

Nginx 已配置：

```nginx
root /usr/qgTest_miniProgram/weChat-edu-video/06-web-h5;
index index.html;
location / {
    try_files $uri $uri/ /index.html;
}
```

更新前端文件，推荐直接运行：

```text
06-tools\05-H5网页部署\01-上传网页版.bat
```

也可以手动：

```powershell
scp -i "$env:USERPROFILE\.ssh\wechat_edu_deploy" `
  .\index.html .\app.js .\style.css `
  root@YOUR_SERVER_IP:/usr/qgTest_miniProgram/weChat-edu-video/06-web-h5/
```

不需要重启 Nginx 或后端。

## 与小程序的关系

- 网页版和小程序共用 API、数据库、功能开关；
- 管理员在网页版或小程序关闭「VIP/购买入口」后，两端都会隐藏；
- 小程序代码仍在审核时，可以先通过网页版体验课程、班级、作业、管理和视频播放。
