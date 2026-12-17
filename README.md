# 微课学堂（weChat-edu-video）

面向教育场景的「视频课程 + 班级作业」平台：微信小程序为主入口，配套 Express 业务后端、Next.js 后台管理系统、电脑上传页与一键部署工具。目录名 `weChat-edu-video` = **WeChat + education + video**。

- **当前版本**：v1.1（2026-12-16 · 后台管理系统上线 + 审核整改）
- **正式域名**：`https://www.qg1601.top`（独立域名，HTTPS）
- **小程序**：27 个页面，`01-miniprogram/`；真实接口 `https://www.qg1601.top/api`
- **后台管理系统**：`https://www.qg1601.top/admin/`，源码 `07-admin/`，本地端口 3200
- **业务后端**：Express + MySQL `weChat_edu`，端口 3100（PM2 `wechat-edu-api`）
- **数据库**：MySQL 5.5+ 兼容；增量 SQL 见 `03-sql/`
- **文档导航**：先看 [04-docs/00-文档索引.md](04-docs/00-文档索引.md)
- **新手操作**：先看 [04-docs/05-操作手册.md](04-docs/05-操作手册.md)

> **小程序合规说明（2026-12-15）**：按微信审核反馈，已从小程序端彻底移除 AI 相关页面、入口、代码与文案，同时移除管理员「功能开关」页；移除文件备份在 `04-docs/已移除页面备份-20261215/`。后台管理系统与旧 H5 不进入小程序代码包。

> **导入小程序时选这个目录**：`E:\qgTest_ClaudeCode\wechat-edu-video\01-miniprogram`（不要选项目根目录）。

---

## 项目简介与功能一览

微课学堂是一套面向 K12 教育场景的在线学习与教学管理平台，采用「微信小程序 + 业务后端 + Web 后台管理系统」三端一体的架构。小程序是学生与老师的主要入口，提供视频课程学习、班级与作业、学习计划、阅读时长、VIP/已购等能力；Express 后端统一承担业务 API、权限校验、分片上传与媒体存储；Next.js 后台管理系统面向学生 / 老师 / 管理员提供与小程序一致的角色视角与教学管理能力，并内置管理员「老师审核」「用户管理」等平台运营功能。项目同时配套一键部署工具、SQL 增量升级脚本与自动化测试脚本，覆盖本地开发、线上部署、回滚与回归验证的完整流程。

**核心功能：**

- **课程与视频**：按年级/学科浏览课程，支持免费、VIP、系列课、单视频四种访问权限；视频采用 2MB 分片上传与断点合并，电脑上传页通过 6 位一次性上传码完成大文件上传。
- **班级与作业**：老师创建班级并生成 6 位邀请码，学生凭邀请码加入；老师布置作业（含截止时间与附件），学生提交文字与图片，老师在线批改打分与评语。
- **学习辅助**：1–12 年级学科映射、学习计划（目标分数/每日时长/每周视频数）、阅读时长任务领取与流水记录、学习进度与历史记录。
- **角色与视角模式**：学生（学习模式）、老师（学习模式/老师模式，需管理员审核）、管理员（学习模式/老师模式/管理员模式）；模式仅切换菜单与页面展示，真实权限始终由服务端按账号角色与资源归属判定。
- **后台管理系统（07-admin）**：用户名/手机号 + 小程序 6 位动态验证码登录（HMAC-SHA256 10 分钟时间槽），提供首页仪表盘、课程中心、视频播放、班级、作业、老师工作台、老师审核、用户管理、账号资料与登录验证码等页面。
- **会员与支付**：VIP 套餐、系列课与单视频下单支付、权益管理；支持 `payment_enabled` 动态开关与本地模拟支付。
- **部署与运维**：`06-tools` 一键部署工具支持本地/线上部署、SQL 增量升级、代码与数据库回滚、后台系统独立部署与状态检查；按项目约定不自动启停 Next.js 服务。

---

## 一、当前能做什么

### 角色与模式

一个账号对应一个真实角色（`weChat_user.role`），登录后可在「我的」切换展示视角；**模式只影响页面展示与菜单，真实权限始终由服务端按账号角色和资源归属判定**。

| 真实角色 | 可选模式 | 说明 |
| --- | --- | --- |
| 学生 `role=1` | 学习模式 | 看课学习、加入班级、提交作业、学习计划、阅读时长、VIP/已购 |
| 老师 `role=2` | 学习模式 / 老师模式 | 老师模式：建课、上传视频、建班、布置与批改作业（仅自有数据）；学习模式：像学生一样学其他老师课程，自己的视频免费 |
| 管理员 `role=9` | 学习模式 / 老师模式 / 管理员模式 | 管理员模式：老师审核、全站数据统计、用户管理（后台）；老师模式：可执行老师全部操作（管理自己创建的数据）；学习模式：学生视角浏览；全站所有视频免权益观看 |

- 无游客模式：小程序必须微信登录；后台必须登录后访问。
- 老师注册需教师邀请码并由管理员审核通过（`audit_status=2`）后解锁老师写操作；管理员无需老师审核，老师模式下可直接上传视频/建课。
- 管理员不能在学生视角加入班级或提交作业（提交作业仅真实学生）。
- 详细权限见 [11-角色功能权限范围表.html](04-docs/11-角色功能权限范围表.html)。

### 后台管理系统（07-admin）

- 入口：`https://www.qg1601.top/admin/`（登录页 `/admin/login`）
- 登录方式：**用户名 `u{id}` 或已绑定手机号 + 个人 6 位验证码**
- 验证码：小程序「我的 → 登录验证码」查看；每 10 分钟自动刷新；与后台共用 `LOGIN_CODE_SECRET` 计算
- 用户名：`weChat_user.username`，存量用户回填 `u{id}`；手机号可手动绑定且允许重复，登录时按验证码反查匹配账号（多账号同时匹配返回 `AMBIGUOUS_ACCOUNT`）
- 会话：HttpOnly Cookie `wechat_edu_session`，7 天有效、2 小时空闲失效；登录失败锁定与 IP 限流，登录日志可审计
- 功能：学生/老师/管理员三视角与模式切换、课程/视频/班级/作业/我的、老师上传与批改、老师审核、**管理员用户管理**（搜索/筛选/详情/启用禁用）、预留上传视频 Web 融合
- 未完成项：旧 H5（`02-web/h5`）仍在根路径 `/` 并行运行，验收后由后台替代；详见 [13-设计](04-docs/13-【设计】后台管理系统设计.md)

### 小程序页面（27 页）

启动/注册、首页、课程列表与详情、视频播放、作业列表/详情/提交、班级列表/详情/创建/加入、老师上传/我的视频/布置作业/提交批改、管理员老师审核、阅读时长、学习计划、VIP、我的已购、学习记录、关于、登录验证码、账号资料。

---

## 二、目录结构

```text
wechat-edu-video/
├─ README.md
├─ 01-miniprogram/                # 微信小程序（原生 + ColorUI，27 个页面）
│  ├─ app.js / app.json / app.wxss
│  ├─ config/index.js             # API 域名、AUTH_MODE、USE_MOCK、DEV_ROLE_SWITCH、分片配置
│  ├─ colorui/ custom-tab-bar/ templates/ mock/
│  ├─ utils/                      # api / remote / guard / feature / access / profile 等
│  └─ pages/
│     ├─ index/ course/ video/ launch/
│     ├─ homework/ class/ teacher/ admin/review/
│     ├─ time/ plan/ vip/ register/
│     └─ my/（index、history、about、purchases、login-code、account）
├─ 02-web/                        # 电脑端网页
│  ├─ h5/                         # 旧 H5 网页版（访问码登录，后续由 07-admin 替代）
│  ├─ upload/                     # 电脑上传页（由后端 /upload 托管）
│  └─ README.md
├─ 03-sql/                        # SQL 源文件
│  ├─ edu-04-升级-20261216-后台管理系统登录.sql  # 当前顶层待执行增量 SQL
│  ├─ 已执行/                     # 已执行 SQL 归档（打包时忽略）
│  ├─ demo-accounts.md
│  └─ README.md
├─ 04-docs/                       # 需求/设计/接口/部署/手册/权限表/后台设计
│  ├─ 00-文档索引.md
│  ├─ 01-需求分析.md … 13-【设计】后台管理系统设计.md
│  ├─ 01-测试报告-20261213/
│  ├─ 02-页面截图/
│  ├─ 03-测试报告-模式权限-20261215/
│  └─ 已移除页面备份-20261215/
├─ 05-server/                     # Express 4 + mysql2 业务 API（端口 3100）
│  ├─ package.json / README.md / .env.example / .env（本地，不提交）
│  ├─ scripts/                    # 测试、检查、数据脚本
│  ├─ storage/                    # 本地媒体目录（不提交）
│  └─ src/                        # app/server/config/db/routes/middleware/services/utils
├─ 06-tools/                      # 一键部署工具（PowerShell/Bash）
│  ├─ 一键部署.bat / 一键部署.ps1  # 唯一入口：本地 / 线上 / 打包 / 配置 / SSH
│  ├─ deploy-local.ps1 / deploy-online.ps1 / pack-only.ps1
│  ├─ config/                     # 部署配置（本机覆盖 local 不提交）
│  ├─ core/                       # 一键部署内部脚本
│  ├─ advanced/                   # 旧工具归档（含 06-后台管理部署）
│  └─ README.md
├─ 07-admin/                      # Next.js 16 后台管理系统（basePath /admin，端口 3200）
│  ├─ app/ components/ lib/ scripts/
│  ├─ proxy.ts / next.config.ts / package.json / start-standalone.sh
│  └─ README.md
└─ release/                       # 打包产物（sql / backend / admin）
```

> 说明：服务器端目录沿用旧名映射——`05-server` → 服务器 `03-server`，`02-web/upload` → `04-web-upload`，`02-web/h5` → `06-web-h5`；后台为 `07-admin`。本地与服务器目录名不同属正常。

---

## 三、本地运行

### 1. 启动后端与数据库

前置：Node.js 18+、MySQL 已启动、`05-server/.env` 已配置数据库连接（参考 `.env.example`）。

```bat
:: 推荐：双击 06-tools\一键部署.bat → 1. 本地一键部署
:: 或手动：
cd 05-server
npm install
npm run dev
```

健康检查：`http://127.0.0.1:3100/api/health`，返回 `{"code":0,"msg":"ok","data":{"status":"ok","db":true}}` 表示已连上 MySQL。

数据库初始化/升级见 `05-server/scripts` 与 `03-sql/`；本地一键部署会执行 `03-sql/` **顶层全部 `.sql`**（子目录 `已执行/` 忽略）。

### 2. 导入小程序

1. 微信开发者工具 → 导入项目，目录选择 `01-miniprogram`；
2. AppID：`wxb486689eef6f302c`；本地联调勾选「不校验合法域名」；
3. `01-miniprogram/config/index.js` 当前默认指向正式域名 `https://www.qg1601.top`；
   本地联调可改为 `http://<电脑局域网IP>:3100` 并将 `AUTH_MODE` 改为 `mock`、`DEV_ROLE_SWITCH` 改为 `true`；
4. 正式配置：`AUTH_MODE: 'wx'`、`USE_MOCK: false`、`DEV_ROLE_SWITCH: false`。

### 3. 启动后台管理系统（手动）

```bash
cd 07-admin
npm install
# 按 .env.local / README 配好 DB、BACKEND_BASE_URL、JWT_SECRET、LOGIN_CODE_SECRET
npm run dev
```

访问：`http://127.0.0.1:3200/admin/`；需先执行 `03-sql/edu-04-升级-20261216-后台管理系统登录.sql`，并保证 `05-server` 已启动。

> 按项目约定：不自动启停/重启 Next 服务，构建与启动由使用者手动执行。

### 4. 电脑上传页

后端启动后打开 `http://127.0.0.1:3100/upload/`；老师在小程序上传页生成一次性上传码（10 分钟有效），电脑端输入后分片上传。

### 5. 测试脚本

```bash
cd 05-server
npm run test:api && npm run test:edge && npm run test:demo && npm run test:pages && npm run test:frontend
```

- 模式权限测试：`node scripts/mode-permission-test.js`、`node scripts/frontend-mode-check.js`（报告在 `04-docs/03-测试报告-模式权限-20261215/`）
- 后台测试：`07-admin/scripts/e2e-test.js`、`07-admin/scripts/ui-smoke.js`（详见 `07-admin/README.md`）

---

## 四、部署与升级（06-tools）

唯一入口：双击 `06-tools/一键部署.bat`。

```text
1. 本地一键部署（代码+SQL / 代码 / SQL / 重启服务）
2. 线上一键部署 / 升级（代码+SQL / 代码 / SQL / 重启 / 状态 / 回滚 / 后台管理系统）
3. 只打包代码 + SQL（生成到 release/）
4. 查看本地状态
5. 查看线上状态
6. 部署配置
0. 退出
```

- 线上子菜单：`7. 部署/升级后台管理系统`、`8. 查看后台管理系统状态`；`1/2` 在后端部署完成后按配置自动部署 `07-admin`（`includeInCodeDeploy=true`），完成后打印后台地址/登录地址。
- 命令行：`一键部署.bat --online-full`、`--online-code`、`--online-sql`、`--online-admin`、`--online-admin-status`、`--pack`、`--pack-admin` 等，完整参数见 [06-tools/README.md](06-tools/README.md)。
- 后台部署细节见 [06-tools/advanced/06-后台管理部署/README.md](06-tools/advanced/06-后台管理部署/README.md)。
- SQL 规则：打包/部署只读取 `03-sql/` 顶层 `.sql`（按文件名排序），执行过的文件人工移入 `已执行/`；顶层没有 `.sql` 时跳过 SQL 步骤。
- 线上首次升级到本版本需确保执行了 `edu-04` 登录相关 SQL（否则小程序登录/后台登录会报错）；生产写库操作请先确认并备份。

---

## 五、发布与审核状态

- ✅ 已配置 `https://www.qg1601.top`（HTTPS/Nginx 反代、证书自动续期）。
- ✅ 后端已部署，`wechat-edu-api` 在线；认证配置为 `AUTH_MODE=wx`、`AUTO_APPROVE_TEACHER=false`、`MOCK_PAY=false`。
- ✅ 后台管理系统部署在 `/admin/`，`wechat-edu-admin` 在线（需 Nginx `/admin/` 反代与 `edu-04` SQL）。
- ✅ 小程序端 AI 内容已彻底移除，旧 H5 与后台不进入小程序代码包。
- ⏳ 正式发布前仍需确认：微信后台合法域名、隐私保护指引、教育类目/资质、支付方案（当前建议免费内容版：`payment_enabled = 0`）、真机回归。
- ⏳ 旧 H5（访问码登录）→ 待后台验收后根路径跳转 `/admin/` 并下线。

详见 [04-docs/08-发布前检查与微信上线清单.md](04-docs/08-发布前检查与微信上线清单.md)、[09-版本升级说明.md](04-docs/09-版本升级说明.md)。

---

## 六、文档索引

| 文档 | 内容 |
| --- | --- |
| [00-文档索引](04-docs/00-文档索引.md) | 顶层文档导航、当前状态、维护约定 |
| [01-需求分析](04-docs/01-需求分析.md) | 角色/模式、业务流程、功能优先级、验收标准 |
| [02-系统设计](04-docs/02-系统设计.md) | 总体架构、小程序/后端/后台、上传/播放、鉴权、数据库概览 |
| [03-数据库与接口](04-docs/03-数据库与接口.md) | 表结构、字段、API 清单、权限过滤、登录验证码/后台接口 |
| [04-部署与实施计划](04-docs/04-部署与实施计划.md) | 本地/服务器部署、Nginx/PM2、后台部署、备份与上线检查 |
| [05-操作手册](04-docs/05-操作手册.md) | 启动、小程序导入、三端操作、后台操作、账号验证码、部署 FAQ |
| [06-年级学习计划与付费设计](04-docs/06-年级学习计划与付费设计.md) | 1-12 年级、多年级、学习计划、VIP/系列/单视频 |
| [07-阅读时长与AI功能设计](04-docs/07-阅读时长与AI功能设计.md) | 阅读时长机制；AI 部分为历史记录（已从端内移除） |
| [08-发布前检查与微信上线清单](04-docs/08-发布前检查与微信上线清单.md) | 发布结论、合规项、支付/隐私/类目与上线步骤 |
| [09-版本升级说明](04-docs/09-版本升级说明.md) | 1.1.0 上传备注、审核说明、发版检查清单、版本记录 |
| [10-动态配置说明](04-docs/10-动态配置说明.md) | 可远程改与需发版项、`payment_enabled` 开关边界 |
| [11-角色功能权限范围表.html](04-docs/11-角色功能权限范围表.html) | 给客户展示的角色/模式/页面功能权限表（含截图） |
| [12-新增微信管理员账号](04-docs/12-【操作】新增微信管理员账号.md) | 本地/线上设置管理员 `role=9`、验证与回滚 |
| [13-后台管理系统设计](04-docs/13-【设计】后台管理系统设计.md) | 后台架构、登录验证码/重号、会话、菜单矩阵、用户管理、上传融合、部署 |
| [06-tools/README.md](06-tools/README.md) | 一键部署工具菜单/配置/命令行/生成物 |
| [07-admin/README.md](07-admin/README.md) | 后台开发、环境变量、Nginx、测试 |
| [05-server/README.md](05-server/README.md) | 后端启动、环境变量、上传/媒体目录、接口说明 |
| [03-sql/README.md](03-sql/README.md) | SQL 执行顺序与规则 |
| [02-web/README.md](02-web/README.md) | H5 与电脑上传页说明（H5 待下线） |
| [03-sql/demo-accounts.md](03-sql/demo-accounts.md) | 演示账号、班级邀请码、数据重建命令 |
| [模式权限测试报告](04-docs/03-测试报告-模式权限-20261215/测试报告.html) | 2026-12-15 API/小程序/H5 模式权限测试结果 |
| [最新页面截图清单](04-docs/02-页面截图/20261215-v2-三种模式切换/截图清单.md) | 51 张角色/模式页面截图及清单 |

---

## 七、下一步

1. 确认线上库已执行 `edu-04-升级-20261216-后台管理系统登录.sql`，验证小程序登录、登录验证码与后台登录全流程。
2. 确认线上 Nginx `/admin/` 反代与 `wechat-edu-admin` 运行正常。
3. 补齐微信后台合法域名、隐私保护指引、教育类目/资质，按 `09-版本升级说明.md` 重新上传提交审核。
4. 旧 H5 验收后切换到 `/admin/`；评估是否下线 `/api/auth/web-login` 与 `WEB_LOGIN_KEY`。
5. 后续把电脑上传页能力收拢进后台登录态上传，保留小程序上传码入口。
