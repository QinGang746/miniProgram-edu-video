# 06 · 一键部署工具

> 唯一入口：**双击 `一键部署.bat`**。
> 一键部署只依赖 `core/` + `config/`，`advanced/` 是旧工具归档，**可以整个删除，不影响一键部署**。

## 1. 主菜单

```text
1. 本地一键部署（代码+SQL / 代码 / SQL / 重启服务 / 后台管理）
2. 线上一键部署 / 升级（代码+SQL / 代码 / SQL / 重启 / 状态 / 回滚 / 后台管理系统）
3. 只打包代码 + SQL（生成到 release/，不上传不部署）
4. 查看本地状态
5. 查看线上状态
6. 部署配置（查看/编辑/切换服务器/测试 SSH/检查远程环境）
0. 退出
```

## 1.1 独立 SSH 密钥工具

双击 **`SSH密钥配置.bat`**（或 `一键部署.bat --ssh`）：按当前 `config/部署配置.json` 的服务器信息生成/检查 SSH 密钥、输出公钥文档 `SSH公钥-复制到服务器.txt`、复制公钥到剪贴板并测试登录；自定义路径会写入 `config/部署配置.local.json`。

- `SSH密钥配置.bat -TestOnly`：只测试 SSH 登录
- `SSH密钥配置.bat -KeyPath "~/.ssh/xxx"`：指定私钥路径生成/检查
- `SSH密钥配置.bat -BootstrapKeyFile "C:path	oworking_key"`：用已有可用私钥自动安装新公钥到服务器

## 2. 功能说明

### 2.1 本地一键部署（主菜单 1）

子菜单：

```text
1. 升级代码 + SQL（后端 + 后台管理，推荐）
2. 只升级代码（后端 + 后台管理）
3. 只升级 SQL（仅执行 03-sql 顶层全部 .sql）
4. 重启服务（后端 + 后台管理）
5. 只升级/部署后台管理系统（07-admin）
0. 返回上一层
```

- 每次操作完成后按 Enter 返回本地子菜单，可继续选择或按 0 返回主菜单。
- 后端后台运行，日志：`05-server/logs/server.log`、`server-error.log`、`server.pid`。
- 本地配置读取 `05-server/.env`（端口、数据库等）。

### 2.2 线上一键部署 / 升级（主菜单 2）

子菜单：

```text
1. 升级代码 + SQL（推荐）
2. 只升级代码（后端 + 上传页 + H5 + 后台管理系统）
3. 只升级 SQL
4. 重启服务
5. 查看状态
6. 回滚（代码 / 数据库）
7. 部署/升级后台管理系统（07-admin，完成后返回访问地址）
8. 查看后台管理系统状态
0. 退出
```

完整流程（1）：
1. 打包 `03-sql/` 顶层全部 `.sql`（按文件名排序，子目录忽略）到 `release/sql/`
2. 上传 SQL 包：服务器先 `mysqldump` 全库备份到 `sql-backup/`，再按顺序执行（`sql-done/<文件名>.<哈希>.applied` 跳过已执行）
3. 打包最新代码：`05-server` + `02-web/upload` + `02-web/h5` 到 `release/backend/`
4. 上传并部署：备份旧代码 → kill/删除旧服务 `wechat-edu-api` → 覆盖代码（保留服务器 `.env`）→ `npm install` → PM2 启动 → 健康检查
5. 如 `admin.includeInCodeDeploy=true`，继续部署 `07-admin`：打包 → 上传 → 备份 → `npm install` → `next build` → PM2 启动 `wechat-edu-admin` → 本地/公网健康检查
6. 最后检查公网 `/api/health`

### 2.3 只打包代码 + SQL（主菜单 3）

只生成到 `release/`，不上传、不执行 SQL、不重启服务：
- SQL 包：`release/sql/wechat-edu-sql-*.zip`（03-sql 顶层全部 .sql）
- 后端包：`release/backend/wechat-edu-backend-*.tar.gz`（05-server + 上传页 + H5）
- 后台包：`release/admin/wechat-edu-admin-*.tar.gz`（07-admin，`admin.includeInCodeDeploy=true` 时）

### 2.4 回滚（线上菜单 6）

- 查看可用备份（代码 `backend-backup/backend-*.tar.gz`、数据库 `sql-backup/*.sql`）
- 回滚代码到最近一次备份：先备份当前代码为 `pre-rollback-*.tar.gz` → 停旧服务 → 还原 → 依赖安装 → 重启 → 健康检查
- 回滚数据库到最近一次备份：先 `mysqldump` 当前库为 `pre-rollback` 备份 → 导入所选备份
- 也支持指定备份文件名；数据库回滚需输入 `YES` 确认

### 2.5 部署配置（主菜单 6）

```text
1. 查看当前生效配置（摘要）
2. 编辑主配置（config\部署配置.json）
3. 编辑本机覆盖（config\部署配置.local.json：私钥/密码）
4. 测试 SSH 连接（使用当前配置）
5. 检查远程服务器环境（Node/npm/pm2/MySQL/unzip/磁盘）
6. 显示配置文件路径
0. 返回
```

## 3. 唯一配置文件（换服务器只改这里）

- 主配置：**`config/部署配置.json`**（可手动修改、可提交到仓库，不含密码/私钥）
- 本机覆盖：`config/部署配置.local.json`（已 gitignore，**不提交**；只写需要覆盖的字段，如 SSH 私钥、数据库密码）
- 解析优先级：环境变量 > `部署配置.local.json` > `部署配置.json`

### 3.1 主配置结构

```json
{
  "server": {
    "host": "YOUR_SERVER_IP",
    "port": 22,
    "user": "root",
    "keyFile": "~/.ssh/wechat_edu_deploy",
    "remoteBase": "/usr/qgTest_miniProgram/weChat-edu-video",
    "mediaRoot": "/usr/qgTest_miniProgram/edu"
  },
  "database": {
    "host": "127.0.0.1", "port": 3306, "name": "weChat_edu",
    "user": "root", "password": "", "passwordEnv": "WECHAT_EDU_DB_PASSWORD",
    "mysqlBin": "mysql", "mysqldumpBin": "mysqldump"
  },
  "domain": {
    "publicBaseUrl": "https://www.qg1601.top",
    "webUploadUrl": "https://www.qg1601.top/upload",
    "adminUrl": "https://www.qg1601.top/admin/",
    "adminLoginUrl": "https://www.qg1601.top/admin/login",
    "healthUrl": "https://www.qg1601.top/api/health"
  },
  "backend": {
    "name": "wechat-edu-api", "port": 3100, "nodeEnv": "production",
    "authMode": "mock", "teacherInviteCode": "EDU2026",
    "autoApproveTeacher": true, "mockPay": true, "keepBackups": 10
  },
  "admin": {
    "includeInCodeDeploy": true,
    "name": "wechat-edu-admin", "port": 3200, "hostname": "127.0.0.1",
    "backendBaseUrl": "http://127.0.0.1:3100",
    "keepBackups": 5,
    "npmInstallCommand": "npm install --no-audit --no-fund",
    "npmRegistry": "https://registry.npmmirror.com"
  },
  "sql": { "keepPacks": 10, "restartCommand": "" }
}
```

所有服务器目录都由 `server.remoteBase` 自动推导：
- 后端：`03-server`、上传页：`04-web-upload`、网页版：`06-web-h5`、后台：`07-admin`
- 脚本目录：`sql-deploy/`、`backend-deploy/`、`admin-deploy/`
- 包目录：`sql-inbox/sql-backup/sql-done`、`backend-inbox/backend-backup/backend-done`、`admin-inbox/admin-backup/admin-done`
- 媒体目录：`server.mediaRoot`

### 3.2 换新服务器步骤

1. 在新服务器准备好环境：**Node.js 20+、npm、pm2、MySQL、mysql/mysqldump 客户端、unzip、curl**；并准备 Nginx + HTTPS（反向代理 `/api`、`/admin/`、静态 `/static/edu`、网页版 `/`）。
2. 修改 `config/部署配置.json`：
   - `server.host / user / port / keyFile`
   - `database.host / port / name / user / password`
   - `domain.*` 改为新服务器域名/地址
   - 如端口/应用名不同，改 `backend.*`、`admin.*`
3. 私钥/密码建议放 `config/部署配置.local.json`（或环境变量 `WECHAT_EDU_SSH_KEY`、`WECHAT_EDU_DB_PASSWORD`、`WECHAT_EDU_SSH_HOST/USER/PORT`）。
4. 运行 `一键部署.bat` → `6. 部署配置` → 测试 SSH 连接、检查远程服务器环境。
5. 运行 `一键部署.bat` → `2. 线上一键部署 / 升级` → `1. 升级代码 + SQL`；首次部署脚本会自动创建远程目录、生成服务器 `.env`（含随机 JWT_SECRET）。
6. 注意：`03-sql/` 里的 SQL 文件写死了数据库名 `weChat_edu`；如需改库名需同步修改 SQL 文件和 `database.name`。

### 3.3 本机覆盖示例

`config/部署配置.local.json`：

```json
{
  "server": { "keyFile": "~/.ssh/qgTest-aomen.pem" },
  "database": { "password": "你的数据库密码" }
}
```

`keyFile` 支持 `~`、`%环境变量%`、绝对路径；相对路径按 `config/` 目录解析。

## 4. 目录结构

```text
06-tools/
├─ 一键部署.bat / 一键部署.ps1   唯一入口（菜单 + 命令行参数）
├─ SSH密钥配置.bat / ssh-key-setup.ps1  独立 SSH 密钥配置/生成工具
├─ deploy-local.ps1              本地一键部署（后端 + 后台管理）
├─ local-admin.ps1               本地后台管理（07-admin Next.js）部署/重启/状态
├─ deploy-online.ps1             线上部署 / 状态 / 回滚 / 后台管理
├─ pack-only.ps1                 只打包代码 + SQL（含后台）
├─ config-tool.ps1               配置查看/编辑/测试 SSH/检查远程环境
├─ config/
│  ├─ 部署配置.json              唯一主配置（可手动修改）
│  └─ 部署配置.local.json        本机覆盖（gitignore）
├─ core/                         一键部署内部实现（不依赖 advanced）
│  ├─ deploy-config.ps1          配置加载/本机覆盖合并
│  ├─ 01-pack-sql.ps1
│  ├─ 02-server-sql-upgrade.ps1 / .sh
│  ├─ 01-deploy-backend.ps1
│  ├─ 02-server-deploy.sh
│  ├─ 02-server-rollback.sh
│  ├─ 01-deploy-admin.ps1
│  └─ 02-server-admin-deploy.sh
├─ advanced/                    旧工具归档（本地测试/安全端口/H5部署等），可删除
└─ README.md
```

## 5. 命令行参数

```bat
一键部署.bat --local            本地部署菜单
一键部署.bat --local-full       本地：升级代码 + SQL
一键部署.bat --local-code       本地：只升级代码
一键部署.bat --local-sql        本地：只升级 SQL
一键部署.bat --local-restart    本地：重启服务（后端 + 后台管理）
一键部署.bat --local-admin      本地：只部署/升级后台管理系统（07-admin）
一键部署.bat --local-status     查看本地状态
一键部署.bat --online           线上部署 / 升级菜单
一键部署.bat --online-full      线上：代码 + SQL 完整升级（含后台）
一键部署.bat --online-code      线上：只升级代码（含后台）
一键部署.bat --online-sql       线上：只升级 SQL
一键部署.bat --online-restart   线上：重启后端服务
一键部署.bat --online-status    查看线上状态
一键部署.bat --online-rollback  线上回滚菜单
一键部署.bat --online-admin     线上：部署/升级后台管理系统
一键部署.bat --online-admin-status 线上：查看后台管理系统状态
一键部署.bat --pack             只打包代码 + SQL 到 release/（不上传不部署）
一键部署.bat --pack-admin       只打包后台管理系统
一键部署.bat --config           部署配置菜单（查看/编辑/测试 SSH）
一键部署.bat --config-status    只查看当前生效配置
一键部署.bat --config-test-ssh  测试当前配置 SSH 连接
一键部署.bat --ssh             独立 SSH 密钥配置/生成工具
一键部署.bat --help             帮助
```

## 6. 生成物与备份

| 生成物 | 位置 |
| --- | --- |
| SQL 发版包 | `release/sql/wechat-edu-sql-*.zip` |
| 后端部署包 | `release/backend/wechat-edu-backend-*.tar.gz` |
| 后台部署包 | `release/admin/wechat-edu-admin-*.tar.gz` |
| 本地后端日志 | `05-server/logs/server.log`、`server-error.log`、`server.pid` |
| 服务器代码备份 | `<remoteBase>/backend-backup/backend-*.tar.gz` |
| 服务器后台备份 | `<remoteBase>/admin-backup/admin-*.tar.gz` |
| 服务器数据库备份 | `<remoteBase>/sql-backup/*.sql` |

常见问题：
- **SSH 登录失败**：运行 `一键部署.bat --config-test-ssh`；检查 `config/部署配置.json` 的 `server.keyFile` 或本机覆盖文件。
- **换服务器后需要确认**：运行 `一键部署.bat --config` 里的“检查远程服务器环境”。
- **本地端口 3100 被占用**：重新执行本地一键部署会自动停旧进程。
- **线上健康检查失败**：运行 `一键部署.bat --online-status`，或 `--online-rollback` 回滚。
