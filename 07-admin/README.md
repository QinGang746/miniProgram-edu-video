# 07-admin · 微课学堂后台管理系统

基于 Next.js 16 App Router + TypeScript + React 19 + MUI + mysql2 的后台管理系统，参考 `mysql-aoMen6HeCai-product` 架构；作为新增 Web 入口，业务权限与数据规则统一复用 `05-server` Express API。

## 功能

- 登录：用户名（`u{id}`）或绑定的手机号 + 小程序「我的 → 登录验证码」6 位验证码（HMAC 10 分钟时间槽刷新）
- 角色与模式：学生 / 老师 / 管理员；老师「学习模式 / 老师模式」；管理员「学习模式 / 老师模式 / 管理员模式」
- 首页（学习 / 老师工作台 / 平台概览）
- 课程、课程详情、视频播放、VIP、学习计划、阅读时长、学习记录、我的已购
- 作业列表/详情/提交、老师布置作业、批改提交
- 班级列表/创建/加入/详情管理
- 我的：账号资料（用户名只读、手机号手动绑定）、登录验证码、关于
- 老师模式：上传视频（分片上传 + 新建课程 + 电脑上传码）、我的视频上下架
- 管理员模式：老师审核、用户管理（搜索/筛选/详情/启用禁用）

## 登录验证码算法

与 `05-server/src/services/loginCode.js` 保持一致，共享环境变量 `LOGIN_CODE_SECRET`：

```
slot = floor(unixSeconds / LOGIN_CODE_STEP_SECONDS)
HMAC_SHA256(LOGIN_CODE_SECRET, `${userId}:${slot}`) 前 4 字节 % 1000000 → 6 位数字
```

两端同一时间槽必须得到相同 6 位验证码；每 10 分钟（600 秒）自动切换。

## 环境变量（`.env.local`）

```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=***
DB_NAME=weChat_edu

BACKEND_BASE_URL=http://127.0.0.1:3100
JWT_SECRET=与 05-server 相同的 JWT_SECRET
LOGIN_CODE_SECRET=与 05-server 相同的 LOGIN_CODE_SECRET
LOGIN_CODE_STEP_SECONDS=600
SESSION_TTL_DAYS=7
SESSION_IDLE_HOURS=2
SESSION_COOKIE_NAME=wechat_edu_session
```

## 本地开发 / 构建

```bash
cd 07-admin
npm install

# 本地运行（访问 http://127.0.0.1:3200/admin/）
npm run dev

# 生产构建
npx next build --webpack
# 启动（standalone 方式）
# 需将 .next/static 拷贝到 .next/standalone/.next/static，public 拷贝到 .next/standalone/public
PORT=3200 node .next/standalone/server.js
```

> 按项目约定：不自动启停/重启 Next 服务，构建与启动由使用者手动执行。

## 数据库

执行 `03-sql/edu-04-升级-20261216-后台管理系统登录.sql`（加 `weChat_user.username`/`phone_verified`、`uk_username`、`idx_phone`，新增 `weChat_admin_session`、`weChat_admin_login_log`）。`phone` 不唯一，允许重复绑定，由验证码反查账号。

## 部署（Nginx 子路径 `/admin/`）

服务器目录：`/usr/qgTest_miniProgram/weChat-edu-video/07-admin`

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

- `/api/` 仍代理到 Express `3100`，`/static/edu/` 指向媒体目录；
- 使用 `output: 'standalone'` 构建，PM2 进程名建议 `wechat-edu-admin`，端口 `3200`。

## 测试

```bash
# 需先启动 05-server(:3100) 与 07-admin(:3200)
node scripts/e2e-test.js   # 认证/会话/重号手机号/BFF 权限等 15 项
node scripts/ui-smoke.js   # Chrome Headless 登录与页面冒烟 11 项
```

## 目录说明

- `app/`：页面与 Route Handlers（`app/api/auth/*`、`app/api/backend/[...path]`、`app/api/media/[...path]`）
- `lib/db.ts`：mysql2 连接池（`query()` 仅 SELECT，写操作用 `execute()`）
- `lib/auth/session.ts`：会话校验/续期/吊销（对齐 aomen）
- `lib/auth/loginCode.ts`：HMAC 6 位验证码
- `lib/auth/modes.ts`：角色→模式→视角映射
- `lib/auth/menus.ts`：视角菜单与路由访问矩阵
- `lib/client/api.ts`：BFF 调用封装
- `components/AuthProvider.tsx` / `AppShell.tsx`：登录态、模式切换、侧边栏壳
- `proxy.ts`：Next 16 中间件（Cookie 乐观检查）
