# SQL 文件说明

按文件名序号执行。数字越小越先执行。

| 顺序 | 文件 | 作用 | 生产环境 |
| --- | --- | --- | --- |
| 01 | `edu-01-建库建表.sql` | 建库、27 张表、学科/年级/VIP 等字典种子 | 执行 |
| 02 | `edu-02-演示数据.sql` | 本地演示用户、课程、视频、班级、作业 | 执行（INSERT IGNORE 幂等；如不需要可移入 `已执行/`） |
| 03 | `edu-03-升级-20261213.sql` | 已有库增量升级（上传会话 `video_id`，幂等判断） | 执行 |

## 执行规则（本地和线上一致）

- 工具默认读取本目录**顶层全部 `*.sql`**，按文件名排序执行；**子目录（如 `已执行/`）自动忽略**。
- 本地：`06-tools/一键部署.bat` → `本地一键部署`，会先执行 SQL 再重启本地后端服务（`05-server/scripts/db.js upgrade`）。
- 线上：`06-tools/一键部署.bat` → `线上一键部署 / 升级`，会自动打包本目录顶层 SQL → 上传 → 备份 → 按顺序执行。
  - 服务器会生成 `sql-done/<文件名>.<sha256前12位>.applied` 标记，同名同内容已执行过自动跳过；文件内容修改后会重新执行。
- 执行完的 SQL 由人工移动到 `已执行/` 子目录归档；移动后下次打包/部署不再包含它。
- `已执行/` 只是归档目录，工具不会自动移动文件。

本地手动命令（等价于旧方式）：

```bash
cd 05-server
npm run db:init    # 只执行 edu-01
npm run db:seed    # 只执行 edu-02
npm run demo:data  # 生成完整演示数据
node scripts/db.js upgrade   # 执行 03-sql 顶层全部 .sql（本地一键部署使用）
```

生产发版包由 `06-tools/advanced/02-SQL发版工具/01-pack-sql.ps1`（或 `06-tools/一键部署.bat` 自动调用）生成到 `release/sql/`，包内结构：

```text
sql/files/001.sql ...   按文件名顺序打包的顶层 SQL
manifest.tsv            包内路径 <TAB> 原文件名 <TAB> sha256 前12位
manifest.json           结构化清单
README-DEPLOY.txt       说明
```

新增升级 SQL：按顺序放顶层，例如 `edu-04-升级-20270101.sql`，无需改服务器脚本。
