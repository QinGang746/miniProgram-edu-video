# 后端部署工具

> 所属：`06-tools` ｜ 入口：`01-上传后端.bat` ｜ 配置：`01-后端部署配置.json` ｜ 总览：[../README.md](../README.md)

把本地 `05-server` 和 `02-web/upload` 上传到服务器，安装依赖并用 PM2 启动。**不处理数据库**，SQL 使用 `02-SQL发版工具` 或手工执行。

## 上传内容

```text
05-server/src
05-server/scripts
05-server/package.json
05-server/package-lock.json
05-server/ecosystem.config.js
05-server/.env.example
05-server/README.md
02-web/upload/
```

> 打包时会映射为服务器端沿用的旧目录名（`03-server/` 与 `04-web-upload/`）；`05-server` 的 SQL 已独立到根目录 `03-sql/`，不随后端上传。

不会上传：

- `node_modules`（服务器 `npm install`）
- `storage` / 媒体文件（服务器用 `MEDIA_ROOT`）
- `logs`
- `.env`（服务器已有则保留，没有才生成）

## 前置条件

- `02-SQL发版工具` 的 SSH 公钥已经能登录服务器；
- 服务器有 Node.js、npm、pm2；
- 服务器数据库 `weChat_edu` 已建好；
- 服务器目录：`/usr/qgTest_miniProgram/weChat-edu-video`。

## 使用

第一次或代码更新后：

```bat
06-tools\advanced\03-后端部署工具\01-上传后端.bat
```

只预演，不连服务器：

```bat
06-tools\advanced\03-后端部署工具\01-上传后端.bat --dry-run
```

查看服务器后端状态：

```bat
06-tools\advanced\03-后端部署工具\01-上传后端.bat --status
```

## 部署流程

1. 本地打包 `wechat-edu-backend-时间.tar.gz` 到 `release/backend/`；
2. 上传到服务器 `backend-inbox/`；
3. 备份现有 `05-server`、`02-web/upload` 到 `backend-backup/`；
4. 覆盖代码，保留服务器 `.env`；
5. 首次部署时生成 `.env`（数据库、媒体目录、JWT）；
6. `npm install --omit=dev`；
7. PM2 启动或重启 `wechat-edu-api`；
8. 检查 `http://127.0.0.1:3100/api/health`，要求 `db:true`；
9. 完成后把 tar.gz 归档到 `backend-done/`。

## 服务器目录

```text
/usr/qgTest_miniProgram/weChat-edu-video/
├─ 05-server/            后端代码 + .env + node_modules
├─ 02-web/upload/        电脑上传页
├─ backend-inbox/        待部署 tar.gz
├─ backend-backup/       部署前代码备份
├─ backend-done/         已部署 tar.gz
├─ backend-deploy/       服务器端部署脚本
└─ sql-*                 SQL 工具目录（独立）
```

媒体目录仍是：

```text
/usr/qgTest_miniProgram/edu/
```

## 配置

`01-后端部署配置.json`：

| 字段 | 作用 |
| --- | --- |
| `sshConfig` | 复用 `02-SQL发版工具/02-服务器升级配置.json` 的 SSH 和数据库账号 |
| `localProjectDir` | 本地项目根目录 |
| `remoteBase` | 服务器项目根目录 |
| `remoteScript` | 服务器端部署脚本路径 |
| `paths.inbox/backup/done` | 上传、备份、归档目录 |
| `mediaRoot` | 后端 `MEDIA_ROOT` |
| `publicBaseUrl` | 后端 `PUBLIC_BASE_URL` |
| `webUploadUrl` | 后端 `WEB_UPLOAD_URL` |
| `app.name` | PM2 应用名 |
| `app.port` | 后端端口 |
| `app.nodeEnv` | `NODE_ENV` |
| `app.authMode` | `mock` 允许 dev-login；正式环境改 `wx` |
| `app.autoApproveTeacher` | 是否自动审核老师 |
| `app.mockPay` | 是否模拟支付 |
| `options.keepBackups` | 保留最近多少个备份 |

SSH 密钥、服务器 IP、数据库密码不在本文件重复配置，直接复用 SQL 发版工具的配置。

## 首次部署生成的 .env

如果服务器 `05-server/.env` 不存在，脚本会生成：

```env
NODE_ENV=production
PORT=3100
PUBLIC_BASE_URL=https://www.qg1601.top
WEB_UPLOAD_URL=https://www.qg1601.top/upload
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=...
DB_NAME=weChat_edu
JWT_SECRET=随机生成
AUTH_MODE=mock
AUTO_APPROVE_TEACHER=true
MOCK_PAY=true
MEDIA_ROOT=/usr/qgTest_miniProgram/edu
```

正式上线前把 `AUTH_MODE` 改为 `wx`，配置 `WX_APPID`、`WX_APP_SECRET`、`ADMIN_OPENIDS`，并换强 JWT_SECRET。

## 后端启动后

服务器本机：

```bash
curl http://127.0.0.1:3100/api/health
```

应返回：

```json
{"code":0,"msg":"ok","data":{"status":"ok","db":true}}
```

外部访问需要服务器安全组/防火墙放行 3100，或后续用 Nginx 反代。

如需服务器重启后自动拉起：

```bash
pm2 startup
pm2 save
```

## 演示数据

后端只连接数据库，不会自动导入课程/视频。演示环境可在服务器执行：

```bash
cd /usr/qgTest_miniProgram/weChat-edu-video/03-server
npm run demo:data
```

会生成 52 用户 / 18 课程 / 43 视频 / 11 班级等演示数据。生产环境不要执行。
