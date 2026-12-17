# 后台管理系统部署工具（07-admin）

> 所属：`06-tools` ｜ 入口：`01-部署后台管理系统.bat` 或 `一键部署.bat` → 线上部署菜单 → `7. 部署/升级后台管理系统`
> 配置：`01-后台部署配置.json`

将本地 `07-admin`（Next.js 16 standalone）打包上传到服务器，在服务器安装依赖、`next build --webpack`、拷贝 standalone 静态资源、用 PM2 启动 `wechat-edu-admin`（端口 3200），并做本地/公网健康检查；**部署完成后打印可访问地址**。

## 本地先决条件

- 已通过 `06-tools/advanced/03-后端部署工具` 部署好后端（服务器存在 `03-server/.env`）；
- 服务器 Node.js ≥ 20、npm、pm2；能访问 npm 源（可在配置 `options.npmRegistry` 指定镜像）；
- 数据库已执行 `03-sql/edu-04-升级-20261216-后台管理系统登录.sql`；
- Nginx 已配置 `/admin/` 反代（脚本部署后会检查公网访问，若未配置会打印 Nginx 片段）。

## 使用

```bat
:: 双击或命令行部署（打包→上传→服务器构建→PM2 启动→健康检查→打印访问地址）
06-tools\advanced\06-后台管理部署\01-部署后台管理系统.bat

:: 只预演，不连服务器
01-部署后台管理系统.bat -DryRun

:: 只查询状态
01-部署后台管理系统.bat -Status

:: 只重启服务
01-部署后台管理系统.bat -Restart

:: 只打包到 release/admin/，不上传
01-部署后台管理系统.bat -PackOnly
```

统一入口命令行：

```bat
06-tools\一键部署.bat --online-admin
06-tools\一键部署.bat --online-admin-status
06-tools\一键部署.bat --pack-admin
```

线上一键部署菜单 `1. 升级代码 + SQL` / `2. 只升级代码` 默认也会在部署完后端后自动执行后台部署（由配置 `includeInCodeDeploy` 控制，设为 false 可关闭）。

## 部署流程

1. 本地打包 `07-admin` 源码（排除 `node_modules`、`.next`、`.env.local`、`logs`）到 `release/admin/wechat-edu-admin-时间.tar.gz`；
2. 上传部署包到服务器 `admin-inbox/`，部署脚本上传到 `admin-deploy/deploy-admin.sh`；
3. 服务器端：
   - 校验包内容；
   - 备份现有 `07-admin` 到 `admin-backup/admin-*.tar.gz`（保留最近 N 个）；
   - 停止旧 PM2 `wechat-edu-admin`（释放 3200）；
   - 覆盖代码（保留服务器 `03-server/.env` 不受影响）；
   - 从 `03-server/.env` 读取 DB、`JWT_SECRET`、`LOGIN_CODE_SECRET` 生成 `07-admin/.env.local`；若后端 `.env` 缺少 `LOGIN_CODE_SECRET` 会自动补齐并重启后端；
   - `npm install` + `npm run build`（next build --webpack）；
   - 复制 `.next/static`、`public` 到 `.next/standalone`；
   - PM2 以 `bash 07-admin/start-standalone.sh` 启动 `wechat-edu-admin`（端口 3200）；
   - 检查 `http://127.0.0.1:3200/admin/login` 返回 200；
   - 检查公网 `https://www.qg1601.top/admin/` 并输出访问地址。
4. 打包文件归档到 `admin-done/`。

## 部署完成后输出

```text
后台管理系统访问地址：https://www.qg1601.top/admin/
后台登录地址：https://www.qg1601.top/admin/login
后端接口：https://www.qg1601.top/api/health
```

## 服务器目录

```text
/usr/qgTest_miniProgram/weChat-edu-video/
├─ 07-admin/         后台代码、.env.local、node_modules、.next/standalone
├─ admin-inbox/      待部署 tar.gz
├─ admin-backup/     部署前备份 admin-*.tar.gz
├─ admin-done/       已部署 tar.gz
└─ admin-deploy/     deploy-admin.sh
```

## Nginx 配置（如公网不可访问需手动配置）

```nginx
location = /admin { return 301 /admin/; }

location /admin/ {
    proxy_pass http://127.0.0.1:3200;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 20m;
}
```

修改后执行 `nginx -t && systemctl reload nginx`。

## 环境变量（服务器自动生成）

`07-admin/.env.local` 由部署脚本从 `03-server/.env` 读取生成：

- `DB_*`（同后端数据库）
- `JWT_SECRET`（BFF 代理签发短时 JWT 用，必须与后端一致）
- `LOGIN_CODE_SECRET`、`LOGIN_CODE_STEP_SECONDS`（登录验证码算法，必须与后端一致）
- `BACKEND_BASE_URL=http://127.0.0.1:3100`
- `SESSION_TTL_DAYS / SESSION_IDLE_HOURS / SESSION_COOKIE_NAME`

不会覆盖服务器 `03-server/.env` 中已有配置；仅缺失密钥时自动补全。

## 配置说明（`01-后台部署配置.json`）

| 字段 | 作用 |
| --- | --- |
| `sshConfig` / `backendConfig` | 复用 SSH 与后端部署配置 |
| `localProjectDir` / `sourceDir` / `outputDir` | 本地源码与打包输出目录 |
| `remoteBase` / `remoteDir` / `remoteScript` | 服务器目录与脚本路径 |
| `paths.inbox/backup/done` | 上传/备份/归档目录 |
| `app.name` / `port` / `hostname` | PM2 名称、监听端口 3200、地址 127.0.0.1 |
| `app.backendBaseUrl` | Next 访问 Express 的地址 |
| `publicUrl` / `publicLoginUrl` / `publicHealthUrl` | 部署完成输出的访问链接 |
| `includeInCodeDeploy` | 一键部署（代码/代码+SQL）是否自动携带后台部署 |
| `options.keepBackups` | 服务器保留备份数量 |
| `options.npmInstallCommand` / `npmRegistry` | 服务器 npm 安装命令/镜像 |
