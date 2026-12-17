# 安全与端口工具

> 所属：`06-tools` ｜ 入口：`01-安全与端口.bat` ｜ 配置：`01-安全配置.json`、`微信参数.local.json` ｜ 总览：[../README.md](../README.md)

切换服务器后端的认证模式，并控制 3100 测试端口启停。

```text
06-tools\advanced\04-安全与端口\01-安全与端口.bat
```

也可以从统一入口选择：

```text
06-tools\00-服务器一键升级.bat → 6. 安全模式 / 测试端口开关
```

## 菜单

```text
1. 查看当前状态
2. 开启 3100 测试端口（启动后端）
3. 关闭 3100 测试端口（停止后端）
4. 切换测试认证（mock + 自动审核 + 模拟支付）
5. 切换安全认证（wx + 关闭自动审核/模拟支付）
6. 配置微信 AppID / AppSecret / 管理员
7. 只写入微信参数（暂不切 wx）
0. 返回
```

命令行参数：

```bat
01-安全与端口.bat --status
01-安全与端口.bat --on
01-安全与端口.bat --off
01-安全与端口.bat --test
01-安全与端口.bat --secure
01-安全与端口.bat --set-wx
01-安全与端口.bat --set-wx-only
```

## 服务器 .env 在哪

真正生效的配置在服务器：

```text
/usr/qgTest_miniProgram/weChat-edu-video/03-server/.env
```

本工具会直接修改这些字段：

```env
AUTH_MODE=mock                 # 测试：允许 dev-login
AUTH_MODE=wx                   # 安全：微信登录
AUTO_APPROVE_TEACHER=true      # 测试：老师自动通过
AUTO_APPROVE_TEACHER=false     # 安全：管理员审核
MOCK_PAY=true                  # 测试：模拟支付
MOCK_PAY=false                 # 安全：真实支付
WX_APPID=
WX_APP_SECRET=
ADMIN_OPENIDS=
```

修改后会自动重启 PM2 并做 `/api/health` 检查。

## 微信参数怎么填

### WX_APPID / WX_APP_SECRET

在微信公众平台获取：

```text
https://mp.weixin.qq.com
→ 开发管理
→ 开发设置
→ 开发者ID
→ AppID / AppSecret
```

- AppID 当前项目是 `wxb486689eef6f302c`；
- AppSecret 只在生成/重置时显示，复制后只放在服务器 `.env`，不要写进小程序代码或公开仓库；
- 重置 AppSecret 后旧值立即失效，需要同步更新服务器。

### ADMIN_OPENIDS

管理员微信 openid，**不是微信号/昵称/手机号**，而是这个微信用户在当前小程序里的 openid。多个用英文逗号分隔。

获取方式：

1. 微信开发者工具控制台执行：

```js
wx.login({ success: r => console.log(r.code) })
```

2. 把 `code`（5 分钟内有效）发给服务端换取登录：

```bash
curl -X POST https://www.qg1601.top/api/auth/wx-login \
  -H "Content-Type: application/json" \
  -d "{\"code\":\"粘贴上面的code\"}"
```

3. 在服务器查询新写入的用户：

```bash
mysql -h127.0.0.1 -uroot -p weChat_edu \
  -e "SELECT id,nickname,role,openid,created_at FROM weChat_user ORDER BY id DESC LIMIT 10;"
```

4. 把对应 `openid` 填到 `adminOpenids`。如果该用户已经以学生身份创建，还需要把它提升为管理员：

```sql
UPDATE weChat_user SET role = 9 WHERE openid = '你的openid';
```

测试模式的 `dev_admin` 只适用于 mock 登录；切到 `wx` 后必须用真实微信 openid。

### 填写方式 A：菜单

```text
01-安全与端口.bat → 6. 配置微信 AppID / AppSecret / 管理员
```

### 填写方式 B：本地 JSON

复制：

```text
微信参数.example.json → 微信参数.local.json
```

填写：

```json
{
  "wxAppId": "wxb486689eef6f302c",
  "wxAppSecret": "你的 AppSecret",
  "adminOpenids": "openid1,openid2"
}
```

然后执行：

```bat
01-安全与端口.bat --set-wx
```

脚本会读取 `微信参数.local.json`，写入服务器 `.env` 并重启。

> `微信参数.local.json` 含 AppSecret，已在 `.gitignore` 中忽略。不要提交、不要发给别人。

## 测试端口开关

- **开启测试端口**：启动/重启 `wechat-edu-api`，3100 重新监听。
- **关闭测试端口**：停止 `wechat-edu-api`，3100 不再监听。

注意：

- 云服务器安全组是否放行 3100 仍要在云控制台设置，本脚本不能修改云安全组；
- 关闭端口是停止后端服务，不只是屏蔽端口；
- 重新开启后，外网访问仍然依赖安全组已放行。

## 认证模式建议

测试阶段：

```env
AUTH_MODE=mock
AUTO_APPROVE_TEACHER=true
MOCK_PAY=true
```

此时 3100 如果对公网开放，任何人都能通过 `/api/auth/dev-login` 模拟管理员。建议安全组只放行自己的 IP。

切换安全模式前必须先配置 `WX_APPID`、`WX_APP_SECRET`，否则脚本会拒绝切换，避免小程序登录直接不可用。

正式上线：

```env
AUTH_MODE=wx
AUTO_APPROVE_TEACHER=false
MOCK_PAY=false
WX_APPID=...
WX_APP_SECRET=...
ADMIN_OPENIDS=...
```

用菜单 6 填入微信参数，或在服务器直接编辑 `.env` 后重启：

```bash
pm2 restart wechat-edu-api --update-env
```

## 配置来源

SSH 地址、用户、私钥、数据库等复用：

```text
06-tools/advanced/02-SQL发版工具/02-服务器升级配置.json
```

本工具自己的目录和端口在：

```text
06-tools/advanced/04-安全与端口/01-安全配置.json
```
