# SQL 发版工具

> 所属：`06-tools` ｜ 入口：`01-打包SQL.bat`、`02-升级服务器SQL.bat` ｜ 字段说明：[配置说明.md](配置说明.md) ｜ 总览：[../README.md](../README.md)

面向生产环境的 SQL 打包、上传、备份、执行工具。只处理**数据库结构**，不部署 Node 代码、不迁移媒体文件。

> 如果你已经在服务器上手动执行了 `edu-01-建库建表.sql`（以及需要的 `edu-03-升级-*.sql`），本次 SQL 部署就已经完成。SSH 密钥和本工具只用于**后续自动化升级**，不是数据库生效的前提。验证 SQL 见文末“已测试范围”上方。

```text
02-SQL发版工具/
├─ 00-SSH密钥配置.bat               生成/检查密钥、复制公钥、测试 SSH
├─ 00-ssh-setup.ps1                 密钥配置实现
├─ SSH公钥-复制到服务器.txt         自动生成的公钥与服务器安装命令
├─ 01-打包SQL.bat                   生成 release/sql/*.zip
├─ 01-pack-sql.ps1                  打包实现
├─ 01-打包SQL配置.json             打包配置
├─ 02-升级服务器SQL.bat             上传并升级
├─ 02-server-sql-upgrade.ps1        本机 SSH/SCP 实现
├─ 02-服务器升级配置.json           服务器/数据库配置
├─ 02-server-sql-upgrade.sh         服务器端执行脚本
├─ 配置说明.md                     两个 JSON 的逐字段说明
└─ README.md
```

SQL 源文件仍在 `03-sql/`：

| 文件 | 作用 |
| --- | --- |
| `edu-01-建库建表.sql` | 建库、27 张表、学科/年级/VIP 字典；可重复执行 |
| `edu-02-演示数据.sql` | 本地演示数据，**生产包默认不包含** |
| `edu-03-升级-*.sql` | 已有库增量升级；按编号/文件名顺序执行 |

---

## 一、打包

双击：

```bat
06-tools\advanced\02-SQL发版工具\01-打包SQL.bat
```

或：

```powershell
cd 06-tools\advanced\02-SQL发版工具
powershell -ExecutionPolicy Bypass -File .\01-pack-sql.ps1
```

输出：

```text
release/sql/wechat-edu-sql-20261213-213154.zip
```

包内结构：

```text
sql/schema.sql
sql/migrations/migrate-20261213.sql
manifest.json          # 版本、文件 SHA256
README-DEPLOY.txt
```

配置：`01-打包SQL配置.json`（每个字段的作用见 [配置说明.md](配置说明.md)）

| 字段 | 说明 |
| --- | --- |
| `sourceSqlDir` | SQL 源目录，默认 `../../03-sql` |
| `outputDir` | 输出目录，默认 `../../release/sql` |
| `dbName` | 写入清单的库名，默认 `weChat_edu` |
| `includeSeed` | 是否打包 `edu-02-演示数据.sql`；生产必须 `false` |
| `migrationPattern` | 升级脚本匹配规则，默认 `edu-*-升级-*.sql` |

新增升级 SQL 时，按顺序在 `03-sql/` 放 `edu-04-升级-YYYYMMDD.sql`，重新打包即可；脚本按文件名排序执行，包内会重命名为 `migrate-YYYYMMDD.sql`。

---

## 二、升级服务器

### 2.1 前置条件

- Windows 已安装 OpenSSH 客户端（`ssh`、`scp`）；
- 服务器只允许公钥登录：默认使用本机 `~/.ssh/wechat_edu_deploy`（或通过本机覆盖/环境变量指定已加入服务器 `authorized_keys` 的私钥，见 2.2）；
- 服务器可用 SSH 登录，且安装了 `mysql`、`mysqldump`、`unzip`；
- 服务器数据库账号有建库/建表/ALTER 权限；
- 已先执行过一次打包，`release/sql/` 下存在 zip。

### 2.2 配置

第一次连接服务器，先运行：

```bat
06-tools\advanced\02-SQL发版工具\00-SSH密钥配置.bat
```

它会生成/检查本机 `~/.ssh/wechat_edu_deploy` 密钥、按需把私钥路径写入本机覆盖配置（不修改仓库内的 JSON）、复制公钥到剪贴板，并生成可复制的公钥文档：

```text
06-tools\advanced\02-SQL发版工具\SSH公钥-复制到服务器.txt
```

文档里包含完整公钥、指纹和服务器端整段安装命令。脚本每次运行都会更新这个文件。

#### 多台电脑 / 动态配置（每台机器各自生效）

仓库里的 `02-服务器升级配置.json` 不再写死某台电脑的绝对路径，`keyFile` 默认为可移植的 `~/.ssh/wechat_edu_deploy`（`~` 按当前登录用户目录展开，也支持 `%USERPROFILE%` 等环境变量）。私钥配置按以下优先级动态解析：

```text
环境变量  >  本机覆盖文件（*.local.json，已 gitignore）  >  仓库配置文件 02-服务器升级配置.json
```

| 方式 | 用法 | 适用场景 |
| --- | --- | --- |
| 默认路径 | 每台电脑把私钥放到 `%USERPROFILE%\.ssh\wechat_edu_deploy` | 推荐，无需改配置 |
| 本机覆盖文件 | 在本目录新建 `02-服务器升级配置.local.json`，可只写需要覆盖的字段：`{ "keyFile": "~/.ssh/my_deploy_key" }`；也可覆盖 host/user/port/database 等 | 每台电脑私钥文件名或账号不同 |
| 环境变量 | `WECHAT_EDU_SSH_KEY=C:\Users\你\.ssh\你的私钥`；另支持 `WECHAT_EDU_SSH_HOST`、`WECHAT_EDU_SSH_USER`、`WECHAT_EDU_SSH_PORT` | 临时切换或 CI |

> 以上动态解析由 `02-SQL发版工具/ssh-config.ps1` 统一实现，SQL 升级、后端部署、安全端口、H5 部署所有脚本共用。`keyFile` 可以是绝对路径、以 `~` 开头的用户目录路径，或相对 `02-SQL发版工具` 的路径。

服务器只接受公钥登录时，还需要在云控制台/VNC 中把公钥追加到服务器一次：

```bash
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
echo '<公钥>' >> "$HOME/.ssh/authorized_keys"
chmod 600 "$HOME/.ssh/authorized_keys"
```

已有其他可用私钥时，可以自动安装：

```bat
00-SSH密钥配置.bat -BootstrapKeyFile "C:\path\to\working_key"
```

只测试 SSH：

```bat
00-SSH密钥配置.bat -TestOnly
```

编辑 `02-服务器升级配置.json`，至少确认这四组：

| 组 | 关键字段 |
| --- | --- |
| SSH | `host`、`user`、`port`、`keyFile` |
| 远程目录 | `remoteScript`、`paths.sqlInbox`、`paths.backup`、`paths.sqlDone` |
| 数据库 | `database.host/port/name/user/password/passwordEnv` |
| 执行选项 | `options.restartCommand`、`options.keepPacks` |

逐字段说明、默认值和常见修改见 [配置说明.md](配置说明.md)。三条原则：

- 服务器工作目录统一在 `/usr/qgTest_miniProgram/weChat-edu-video`，媒体仍在 `/usr/qgTest_miniProgram/edu`，两者分开；
- `keyFile` 留空时尝试密码登录；当前服务器只接受公钥，必须填已授权的私钥（默认 `~/.ssh/wechat_edu_deploy`）；
- 生产建议 `password` 留空，改用环境变量 `WECHAT_EDU_DB_PASSWORD`，避免把生产密码写进文件。

### 2.3 执行

双击后按提示输入 SSH 密码：

```bat
06-tools\advanced\02-SQL发版工具\02-升级服务器SQL.bat
```

指定 zip：

```bat
06-tools\advanced\02-SQL发版工具\02-升级服务器SQL.bat "F:\...\release\sql\wechat-edu-sql-20261213-213154.zip"
```

只查状态（上传执行脚本，但不执行 SQL）：

```bat
06-tools\advanced\02-SQL发版工具\02-升级服务器SQL.bat --status
```

本地预演，不连接服务器：

```powershell
cd 06-tools\advanced\02-SQL发版工具
powershell -ExecutionPolicy Bypass -File .\02-server-sql-upgrade.ps1 -DryRun
powershell -ExecutionPolicy Bypass -File .\02-server-sql-upgrade.ps1 -DryRun -Status
```

> BAT 参数是位置参数，`--status` / `--dry-run` 单独使用；组合参数请直接用 PowerShell 的 `-Status -DryRun`。

### 2.4 服务器端做了什么

工作目录：`/usr/qgTest_miniProgram/weChat-edu-video`。

1. 创建 `sql-inbox`、`sql-backup`、`sql-done`；
2. 若数据库已存在，先用 `mysqldump --single-transaction --routines --triggers` 全库备份；
3. 执行包内 `schema.sql`（由 `edu-01-建库建表.sql` 重命名；建库/建表/字典，可重复执行）；
4. 逐个执行 `migrations/*.sql`，已执行的写标记到 `sql-done/<文件名>.applied`，后续跳过；
5. 验证表数量、用户数、视频数、班级数；
6. 把 zip 移到 `sql-done`；
7. 可选执行 `restartCommand`；
8. 按 `keepPacks` 清理旧 zip；
9. 全过程写日志：`sql-backup/sql-upgrade-YYYYMMDD-HHMMSS.log`。

首次在空服务器执行时数据库不存在，自动跳过备份，直接按全新安装建库建表。

### 2.5 手工执行（不使用 SSH 脚本）

```bash
unzip wechat-edu-sql-20261213-213154.zip -d /tmp/sql-pack
mysql --default-character-set=utf8mb4 -uroot -p < /tmp/sql-pack/sql/schema.sql
mysql --default-character-set=utf8mb4 -uroot -p weChat_edu < /tmp/sql-pack/sql/migrations/migrate-20261213.sql
```

已有生产库执行前先备份：

```bash
mysqldump --single-transaction --routines --triggers -uroot -p weChat_edu > weChat_edu-backup.sql
```

---

## 三、回滚与恢复

升级脚本不自动回滚。需要恢复时：

```bash
mysql -uroot -p -e "DROP DATABASE IF EXISTS weChat_edu; CREATE DATABASE weChat_edu DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;"
mysql --default-character-set=utf8mb4 -uroot -p weChat_edu < sql-backup/weChat_edu-YYYYMMDD-HHMMSS.sql
```

注意：

- 恢复会覆盖当前库，先确认备份文件完整；
- `schema.sql` 只建表、不删表；真正有数据风险的升级 SQL 必须先备份；
- 生产环境不要执行 `seed-dev.sql`；
- 数据库密码、AppSecret、JWT 密钥不要提交到公开仓库。

---

## 四、部署后验证

在服务器执行：

```bash
mysql --default-character-set=utf8mb4 -uroot -p <<'SQL'
SELECT COUNT(*) AS tables_count
  FROM information_schema.tables WHERE table_schema='weChat_edu';
SELECT COUNT(*) AS subjects FROM weChat_edu.weChat_subject;
SELECT COUNT(*) AS grades   FROM weChat_edu.weChat_grade;
SHOW COLUMNS FROM weChat_edu.weChat_upload_session LIKE 'video_id';
SQL
```

正常结果：

```text
tables_count = 27
subjects = 10
grades = 12
video_id 字段存在
```

说明：

- 27 张表 + 10 个学科 + 12 个年级，说明 `edu-01-建库建表.sql` 执行成功；
- `video_id` 存在，说明 `edu-03-升级-20261213.sql` 也已包含；
- SQL 只建库表，不会部署 Node 代码；后端 `.env` 仍需配置 `DB_NAME=weChat_edu` 并启动 API。

---

## 五、已测试范围

在本地 MySQL `weChat_edu` 上实际执行过：

- 打包：生成 zip，校验 `sql/schema.sql`、`migrations/*.sql`、`manifest.json`，且不含 seed；
- 首次升级：备份 → schema → migration → 验证 27 表 / 52 用户 / 43 视频 / 11 班级 → 归档；
- 重复升级：schema 可重复执行，migration 命中 `.applied` 标记后跳过；
- `--status`：列出待执行/已执行包、最近备份、表与数据量；
- `02-server-sql-upgrade.ps1 -DryRun`：校验参数、zip 选择与远程命令拼装。

未能自动验证：真实服务器 SSH 登录与生产 MySQL 执行（需要服务器 SSH 凭据）。
