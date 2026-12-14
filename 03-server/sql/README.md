# SQL 文件说明

按文件名序号执行。数字越小越先执行。

| 顺序 | 文件 | 作用 | 生产环境 |
| --- | --- | --- | --- |
| 01 | `edu-01-建库建表.sql` | 建库、27 张表、学科/年级/VIP 等字典种子 | 执行 |
| 02 | `edu-02-演示数据.sql` | 本地演示用户、课程、视频、班级、作业 | **不执行** |
| 03 | `edu-03-升级-20261213.sql` | 已有库增量升级（上传会话 `video_id`） | 执行 |

本地初始化：

```bash
cd 03-server
npm run db:init    # 01
npm run db:seed    # 02
npm run demo:data  # 生成完整演示数据
```

生产发版：

```text
edu-01-建库建表.sql → edu-03-升级-20261213.sql
```

生产包由 `05-工具集/02-SQL发版工具/01-打包SQL.bat` 生成；包内会重命名为：

```text
sql/schema.sql
sql/migrations/migrate-YYYYMMDD.sql
```

这样服务器端脚本不用处理中文文件名。

新增升级 SQL：

```text
edu-04-升级-20270101.sql
```

`edu-*.sql` 按序号执行，不需要改服务器脚本。
