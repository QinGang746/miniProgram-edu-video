module.exports = {
  // 正式域名（HTTPS）；本地联调可改回 http://192.168.31.176:3100
  BASE_URL: 'https://www.qg1601.top/api',
  STATIC_BASE_URL: 'https://www.qg1601.top',
  WEB_UPLOAD_URL: 'https://www.qg1601.top/upload',
  AUTH_MODE: 'wx',
  USE_MOCK: false,
  // 正式 wx 登录后角色由服务端返回，隐藏本地预览角色
  DEV_ROLE_SWITCH: false,
  CHUNK_SIZE: 2 * 1024 * 1024,
  UPLOAD_CONCURRENCY: 2
}
