# 微课学堂后端 API

Node.js + Express + MySQL，兼容 MySQL 5.5+。提供登录、用户、年级学科、课程视频、班级作业、分片上传、电脑上传码、商品订单权益、阅读时长、AI 开关白名单和后台审核接口。

小程序已切换真实接口：`../02-miniprogram/config/index.js` 为 `USE_MOCK: false`。联调前先启动本服务，并确保本地 `weChat_edu` 已初始化。

## 一、快速启动

```bash
cd 03-server
npm install
cp .env.example .env        # 修改数据库密码、JWT_SECRET、MEDIA_ROOT
npm run db:init             # 建库/建表/种子学科、年级、商品、任务
npm run db:seed             # 可选：导入本地演示用户/课程/班级/作业
# 已有旧库升级上传会话字段：mysql ... < sql/edu-03-升级-20261213.sql
npm run dev                 # http://127.0.0.1:3100
```

健康检查：

```bash
curl http://127.0.0.1:3100/api/health
# {"code":0,"msg":"ok","data":{"status":"ok","db":true}}
```

端到端冒烟（需服务已启动）：

```bash
node scripts/smoke.js       # 16 组核心链路
node scripts/edge-check.js  # 18 组权限/并发/上传边界
node scripts/demo-check.js  # 7 组 demo 数据验证
node scripts/frontend-page-smoke.js  # 28 个真实数据页面入口
node scripts/frontend-check.js       # 15 组页面写接口联调
```

## 二之一、演示数据

```bash
npm run demo:data
```

生成后总数据为 52 个用户（42 学生 / 9 老师 / 1 管理员）、18 门课程、43 个视频、11 个班级、19 份作业及提交/商品/权益/学习记录等，并写入 `sql/demo-accounts.md`。

在 `AUTH_MODE=mock` 下可按 openid 登录：

```bash
curl -X POST http://127.0.0.1:3100/api/auth/dev-login \
  -H "Content-Type: application/json" \
  -d "{\"openid\":\"demo_teacher_1102\"}"
```

常用账号：`demo_teacher_1102`（数学）、`demo_teacher_1101`（语文）、`demo_student_1026`（一年级）、`dev_admin`（管理员）。demo 班级邀请码 `DEMO01` ~ `DEMO08`。重复执行 `demo:data` 会重建 demo 数据段，不影响 `dev_student/dev_teacher/dev_admin`。

演示账号通过开发登录接口创建，不需要密码：

```bash
curl -X POST http://127.0.0.1:3100/api/auth/dev-login \
  -H 'Content-Type: application/json' \
  -d '{"role":"student"}'    # student / teacher / admin
```

`AUTH_MODE=mock` 时才会开启 `dev-login`；生产环境必须改为 `wx`。

## 二、目录

```text
03-server/
├─ src/
│  ├─ app.js / server.js       # 路由装配与启动
│  ├─ config.js                # 环境变量
│  ├─ db.js                    # mysql2 连接池 / 事务
│  ├─ middleware/              # JWT、错误处理
│  ├─ routes/                  # auth/user/catalog/courses/videos/classes/homework/upload/payments/time/ai/teacher/admin/studyPlan
│  ├─ services/                # 权益判定、支付权益、上传落盘、AI 开关
│  └─ utils/                   # 响应、日期、序列化、ID
├─ sql/edu-01-建库建表.sql      # 27 张表 + 字典/商品/任务/开关种子
├─ sql/edu-02-演示数据.sql      # 本地基础演示数据
├─ sql/demo-accounts.md        # demo 老师/学生账号与班级邀请码
├─ sql/edu-03-升级-20261213.sql # 旧库上传会话字段迁移
├─ sql/README.md               # SQL 执行顺序说明
├─ scripts/smoke.js            # 16 组核心链路
├─ scripts/edge-check.js       # 18 组权限/并发/上传边界
├─ scripts/demo-check.js       # 7 组 demo 数据验证
├─ scripts/generate-demo-data.js
├─ storage/                    # 本地媒体目录（.gitignore）
└─ .env.example
```

## 三、环境变量

| 变量 | 说明 |
| --- | --- |
| `PORT` | 服务端口，默认 3100 |
| `TRUST_PROXY` | 部署在 Nginx 后设为 1，便于按真实 IP 限流；本地直连设 0 |
| `PUBLIC_BASE_URL` | 返回给前端的静态资源域名 |
| `DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME` | MySQL 连接；密码只放 `.env` |
| `JWT_SECRET` | 登录 token 密钥，生产必须替换为长随机值 |
| `AUTH_MODE` | `mock` / `wx`；`mock` 才允许 `dev-login` |
| `WX_APPID / WX_APP_SECRET` | 微信登录，只放服务端 |
| `TEACHER_INVITE_CODE` | 老师注册邀请码，默认 `EDU2026` |
| `AUTO_APPROVE_TEACHER` | 本地可设 true 免管理员审核 |
| `MOCK_PAY` | true 时允许模拟支付/解锁；上线接微信支付后设 false |
| `MEDIA_ROOT` | 媒体根目录。服务器建议 `/usr/qgTest_miniProgram` |
| `MAX_VIDEO_BYTES` | 单视频上限，默认 1GB |
| `MAX_CHUNK_BYTES` | 单分片上限，默认 10MB |
| `UPLOAD_TICKET_TTL_MINUTES` | 电脑上传码有效期，默认 10 分钟 |
| `AI_PROVIDER/AI_BASE_URL/AI_API_KEY/AI_MODEL` | OpenAI-compatible 服务；`mock` 时返回演示结果 |

## 四、媒体目录约定

`MEDIA_ROOT` 直接作为 `/static/edu` 的根：

```text
/usr/qgTest_miniProgram/
├─ videos/{subjectCode}/{YYYYMM}/{uuid}.mp4
├─ images/{YYYYMM}/{uuid}.jpg
├─ covers/{YYYYMM}/...
└─ temp/{uploadId}/000000.part
```

接口返回相对路径 `/static/edu/videos/math/202612/xxx.mp4`，并由 `PUBLIC_BASE_URL` 拼成绝对地址。

> 代码目录与媒体目录分离；Nginx 只暴露媒体目录下的文件，不要把源码目录映射为静态资源。

## 五、接口分组

| 前缀 | 内容 |
| --- | --- |
| `/api/auth` | 微信/开发登录、完善资料 |
| `/api/user` | 我的信息、学习记录、修改年级 |
| `/api/subjects` `/api/grades` `/api/banners` | 字典与轮播 |
| `/api/courses` | 课程列表/详情/老师 CRUD |
| `/api/videos` | 视频列表/详情/访问判定/创建/上下架/模拟解锁 |
| `/api/learning` | 进度上报、继续学习、历史 |
| `/api/classes` | 建班、邀请码加入、成员、归档 |
| `/api/homework` | 发布、提交、提交列表、批改 |
| `/api/upload` | 分片上传、合并、图片、电脑上传码 |
| `/api/products` `/api/orders` `/api/entitlements` | 商品、订单、模拟支付、权益 |
| `/api/time` | 阅读时长账户、任务、观看会话心跳、流水 |
| `/api/ai` | AI 解题/批改、功能配置、任务查询 |
| `/api/teacher` | 老师统计、我的视频、我的课程、任教年级 |
| `/api/admin` | 老师审核、平台统计、功能开关与白名单 |
| `/api/study-plan` | 学习计划 |

完整字段与请求示例见 `../01-docs/03-数据库与接口.md`。

## 六、关键规则

- 老师写操作要求 `role=2 AND audit_status=2`，且课程/班级/视频必须属于本人。
- 学生只能看到已加入班级的作业；提交前校验班级成员、作业状态和截止时间。
- 已批改的提交默认拒绝再次提交（3002）；截止后提交返回 3001。
- 视频访问：免费直接看；VIP 会员免阅读时长；非 VIP 可用阅读时长看 VIP；系列/单视频必须已购买或价格为 0。
- 阅读时长心跳单次增量上限 30 秒，由服务端扣减，客户端不能直接改余额。
- 上传码一次性、10 分钟过期；上传 token 只能调用上传接口。
- 同一上传文件只能绑定一条视频。
- AI 功能：全局开关开启或命中用户/角色/年级白名单；管理员始终可用。
- 平台管理员不能审核/禁用自己。

## 七、尚未接入的外部能力

- **微信支付**：当前只实现 mock 下单/支付/授予权益；`/api/pay/notify` 未配置商户证书时返回 501。上线需要商户号、APIv3 密钥、证书、回调验签和退款流程。
- **AI 供应商**：默认 mock；配置 OpenAI-compatible 服务后会调用，但提示词与成本控制仍需按业务调整。
- **视频转码/时长**：当前直接保存原文件，`duration` 由客户端上报；生产建议接入 FFmpeg/云点播回写真实时长，并做防盗链。
- **小程序页面**：已接真实 API（`USE_MOCK: false`）；播放器仍用课程时长模拟进度，未接原生 `<video>`。

## 八、部署提示

推荐使用 `05-工具集/03-后端部署工具/01-上传后端.bat` 自动上传 `03-server` + `04-web-upload`、生成 `.env`、安装依赖并重启 PM2。

1. 服务器安装 Node 18+、MySQL，创建媒体目录并给运行用户写权限；
2. `03-server/.env` 设置 `NODE_ENV=production`、`MEDIA_ROOT=/usr/qgTest_miniProgram/edu`；联调期 `AUTH_MODE=mock`，上线改 `wx`、`MOCK_PAY=false`、强随机 `JWT_SECRET`；
3. 使用 PM2/systemd 常驻：`pm2 start ecosystem.config.js --only wechat-edu-api --env production`；
4. Nginx 反向代理 `/api` 到 3100，并把 `/static/edu` 映射到媒体目录；
5. 微信后台配置 HTTPS 合法域名；数据库和 AppSecret 不得写入小程序代码或仓库。
