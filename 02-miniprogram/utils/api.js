const config = require('../config/index')

const TOKEN_KEY = 'apiToken'

function getToken() {
  return wx.getStorageSync(TOKEN_KEY) || ''
}

function setToken(token) {
  if (token) wx.setStorageSync(TOKEN_KEY, token)
  else wx.removeStorageSync(TOKEN_KEY)
}

function clearToken() {
  wx.removeStorageSync(TOKEN_KEY)
}

function request(path, options) {
  const opts = options || {}
  const token = getToken()
  const header = Object.assign({ 'Content-Type': 'application/json' }, opts.header || {})
  if (token) header.Authorization = `Bearer ${token}`
  return new Promise((resolve, reject) => {
    wx.request({
      url: config.BASE_URL + path,
      method: opts.method || 'GET',
      data: opts.data,
      header,
      timeout: opts.timeout || 15000,
      success(res) {
        const body = res.data || {}
        if (res.statusCode === 401 || body.code === 401) {
          clearToken()
          reject({ code: 401, msg: body.msg || '登录已过期' })
          return
        }
        if (body.code === 0) {
          resolve(body.data)
          return
        }
        reject({ code: body.code || res.statusCode, msg: body.msg || '请求失败' })
      },
      fail(err) {
        reject({ code: -1, msg: (err && err.errMsg) || '网络请求失败' })
      }
    })
  })
}

function devLogin(payload) {
  return request('/auth/dev-login', { method: 'POST', data: payload })
}

function wxLogin(code) {
  return request('/auth/wx-login', { method: 'POST', data: { code } })
}

function completeProfile(payload) {
  return request('/auth/complete-profile', { method: 'POST', data: payload })
}

function uploadFile(path, filePath, name, formData) {
  const token = getToken()
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      url: config.BASE_URL + path,
      filePath,
      name: name || 'file',
      formData: formData || {},
      header: token ? { Authorization: `Bearer ${token}` } : {},
      success(res) {
        let body
        try { body = JSON.parse(res.data) } catch (err) { body = { code: res.statusCode, msg: '上传返回异常' } }
        if (body.code === 0) resolve(body.data)
        else reject({ code: body.code || res.statusCode, msg: body.msg || '上传失败' })
      },
      fail(err) {
        reject({ code: -1, msg: (err && err.errMsg) || '上传失败' })
      }
    })
  })
}

module.exports = {
  getToken,
  setToken,
  clearToken,
  request,
  devLogin,
  wxLogin,
  completeProfile,
  uploadFile
}
