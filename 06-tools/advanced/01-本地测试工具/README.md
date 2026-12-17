# 本地测试工具

> 所属：`06-tools` ｜ 主入口：`本地测试工具.bat` ｜ 兼容别名：`test-run.bat` ｜ 配置：`test-config.json` ｜ 总览：[../README.md](../README.md)

用于本地 `weChat_edu` + `05-server` + `01-miniprogram` 的一键检查与测试。

## 快速使用

双击：

```text
本地测试工具.bat
```

英文别名 `test-run.bat` 仍可用。或在命令行执行：

```bat
cd E:\qgTest_ClaudeCode\weChat-edu-video\06-tools\advanced\01-本地测试工具
本地测试工具.bat env
本地测试工具.bat db
本地测试工具.bat start
本地测试工具.bat health
本地测试工具.bat test-api
本地测试工具.bat test-frontend
本地测试工具.bat all
```

### 菜单动作

| 参数 | 作用 |
| --- | --- |
| `menu`（默认） | 打开交互菜单 |
| `env` | 检查 Node、npm、MySQL、目录、端口、小程序 `USE_MOCK` |
| `db` | 连接 `weChat_edu`，检查 27 表和各表数量 |
| `start` | 启动后端；若端口已占用则不重复启动 |
| `stop` | 停止 3100 端口及 `node --watch` 父进程树 |
| `health` | 请求 `/api/health`，要求 `db=true` |
| `test-api` | 运行后端 16 + 18 + 7 组测试 |
| `test-frontend` | 运行真实数据 28 页面加载 + 15 组写接口联调 |
| `test-all` / `all` | 环境检查 + 数据库 + 启动/健康 + 全部测试 |
| `report` | 打开真实接口联调 HTML 报告 |
| `upload` | 打开电脑上传页 |

## 配置文件

所有可调参数在 `test-config.json`：

```json
{
  "api": { "baseUrl": "http://127.0.0.1:3100", "port": 3100 },
  "database": {
    "host": "127.0.0.1",
    "port": 3306,
    "user": "root",
    "password": "YOUR_DB_PASSWORD",
    "passwordEnv": "WECHAT_EDU_DB_PASSWORD",
    "name": "weChat_edu",
    "mysqlExe": "mysql",
    "expectedTables": 27
  },
  "server": { "startCommand": "npm run dev", "waitSeconds": 12 },
  "tests": { "api": [], "frontend": [] },
  "paths": { "report": "...", "uploadPage": "..." }
}
```

### 关键配置说明

- `database.password`：本地开发密码。
- **和 `05-server/.env` 保持一致**：`test-config.json` 只用于脚本检查数据库；后端启动实际读取 `05-server/.env`，两边的库名/账号/密码应同步。
- `database.passwordEnv`：如果设置了该环境变量，优先使用环境变量，避免把密码写进配置。
- `database.mysqlExe`：如果 `mysql` 不在 PATH，可填完整路径，例如：

```json
"mysqlExe": "E:\\3.4.1-DB-Mysql8.4.13\\bin\\mysql.exe"
```

- `server.startCommand`：默认 `npm run dev`；脚本会在新窗口执行。
- `tests.api` / `tests.frontend`：可增删测试步骤，格式：

```json
{ "name": "显示名称", "command": "npm run xxx" }
```

- `paths.report`：报告路径，支持相对 `01-本地测试工具` 的路径。
- `paths.uploadPage`：电脑上传页地址。

## 注意

1. `start` 会新开一个 `cmd` 窗口启动 `npm run dev`，请保持该窗口运行。
2. 如果 3100 已被占用，`start` 不会重复启动。
3. `stop` 会结束 3100 端口和 `node --watch` 父进程；如果你在另一个终端手动运行后端，该终端可能回到命令行。
4. `test-api` 和 `test-frontend` 会产生测试订单/作业/班级/视频等数据。需要一个干净演示环境时执行：

```bat
cd ..\..\05-server
npm run demo:data
```

5. `test-config.json` 含本地数据库密码，不要把它提交到公开仓库；团队环境建议设置 `WECHAT_EDU_DB_PASSWORD` 并将配置里的密码留空。
