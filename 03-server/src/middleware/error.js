const multer = require('multer')
const { ApiError } = require('../utils/http')

function notFoundHandler(req, res) {
  res.status(404).json({ code: 404, msg: '接口不存在', data: null })
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err)
  if (err instanceof ApiError) {
    return res.status(err.httpStatus || 200).json({ code: err.code, msg: err.message, data: null })
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? '文件超过大小限制' : `上传失败：${err.code}`
    return res.status(200).json({ code: 2002, msg: message, data: null })
  }
  console.error('[server error]', err && err.stack ? err.stack : err)
  res.status(500).json({ code: 5000, msg: '服务器内部错误', data: null })
}

module.exports = { notFoundHandler, errorHandler }
