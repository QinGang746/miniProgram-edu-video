# H5 网页部署工具

把本地 `02-web/h5` 上传到服务器：

```text
/usr/qgTest_miniProgram/weChat-edu-video/06-web-h5
```

不需要重启 Nginx 或后端。

## 使用

双击：

```text
06-tools\advanced\05-H5网页部署\01-上传网页版.bat
```

预演：

```bat
06-tools\advanced\05-H5网页部署\01-上传网页版.bat --dry-run
```

## 流程

1. 读取 `02-SQL发版工具/02-服务器升级配置.json` 的 SSH 配置；
2. 上传 `index.html`、`app.js`、`style.css`、`README.md`；
3. 对比本地和远程 MD5；
4. 检查：

```text
https://www.qg1601.top/
https://www.qg1601.top/app.js
https://www.qg1601.top/style.css
https://www.qg1601.top/api/health
```

## 注意

- 只上传 `02-web/h5`，不会改后端、数据库、Nginx 配置；
- 如果修改了 Nginx 配置，需要另外执行 `nginx -t && systemctl reload nginx`；
- 网页版本地预览可以直接打开 `02-web/h5/index.html` 吗？本地 `file://` 无法请求 `/api`，请用服务器地址或本地起静态服务代理。
