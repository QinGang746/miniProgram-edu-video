# 02 · 电脑端网页代码

电脑端相关代码统一放在本目录，两个子目录共用 `05-server` 的同一套 API 和 `weChat_edu` 数据库。

```text
02-web/
├─ h5/        # 网页版 H5（https://www.qg1601.top/），原生 HTML/CSS/JS，无构建步骤
└─ upload/    # 老师电脑端视频上传页，由后端 /upload 托管，也可直接打开 index.html
```

## h5/ —— 网页版

- 网页访问码登录：`POST /api/auth/web-login`，访问码在服务器 `.env` 的 `WEB_LOGIN_KEY`。
- 部署：服务器目录 `/usr/qgTest_miniProgram/weChat-edu-video/06-web-h5`（线上目录名暂沿用旧结构）。
  更新用 `06-tools/05-H5网页部署/01-上传网页版.bat`。

## upload/ —— 电脑上传页

- 老师在“上传视频”页生成一次性 6 位上传码（10 分钟有效），电脑打开 `/upload` 输入码兑换上传 token 后分片上传。
- 本地直连默认请求 `http://127.0.0.1:3100/api`；由后端托管时走同源 `/api`。
- 后端 `05-server/src/app.js` 会优先读取本地 `02-web/upload`，线上兼容旧目录 `04-web-upload`。

详细说明见 [h5/README.md](h5/README.md)。
