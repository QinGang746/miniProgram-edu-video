class ApiError extends Error {
  constructor(code, message, httpStatus = 200) {
    super(message || 'error')
    this.code = code
    this.httpStatus = httpStatus
  }
}

const badRequest = (msg = '参数不合法') => new ApiError(1001, msg)
const unauthorized = (msg = '未登录或登录已过期') => new ApiError(401, msg, 401)
const forbidden = (msg = '无权限') => new ApiError(403, msg, 403)
const notFound = (msg = '资源不存在') => new ApiError(404, msg, 404)

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
}

function ok(res, data = null, msg = 'ok') {
  res.json({ code: 0, msg, data })
}

function fail(res, code, msg, httpStatus = 200) {
  res.status(httpStatus).json({ code, msg, data: null })
}

function pageParams(req) {
  const page = Math.max(1, Number(req.query.page) || 1)
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 10))
  return { page, pageSize, offset: (page - 1) * pageSize }
}

function pageResult(list, page, pageSize, total) {
  return { list, page, pageSize, total, hasMore: page * pageSize < total }
}

module.exports = {
  ApiError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  asyncHandler,
  ok,
  fail,
  pageParams,
  pageResult
}
