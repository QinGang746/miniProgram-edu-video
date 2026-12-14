const express = require('express')
const config = require('../config')
const db = require('../db')
const access = require('../services/access')
const payments = require('../services/payments')
const { authRequired } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, forbidden, notFound } = require('../utils/http')
const { nowText } = require('../utils/date')

const router = express.Router()

router.get('/products', authRequired, asyncHandler(async (req, res) => {
  const where = ['status = 1']
  const params = []
  if (req.query.type) { where.push('type = ?'); params.push(Number(req.query.type)) }
  if (req.query.refId) { where.push('ref_id = ?'); params.push(Number(req.query.refId)) }
  const rows = await db.query(
    `SELECT id, type, ref_id, title, price, original_price, duration_days, sort
       FROM weChat_product WHERE ${where.join(' AND ')} ORDER BY sort ASC, id ASC`,
    params
  )
  ok(res, rows.map(r => ({
    id: Number(r.id),
    type: Number(r.type),
    refId: Number(r.ref_id),
    title: r.title,
    price: Number(r.price),
    originalPrice: Number(r.original_price),
    durationDays: Number(r.duration_days)
  })))
}))

router.post('/orders', authRequired, asyncHandler(async (req, res) => {
  const productId = Number(req.body.productId)
  if (!Number.isInteger(productId)) throw badRequest('productId 不能为空')
  const product = await db.one('SELECT * FROM weChat_product WHERE id = ? AND status = 1', [productId])
  if (!product) throw notFound('商品不存在或已下架')
  if (Number(product.type) === 2 || Number(product.type) === 3) {
    const owned = await access.hasEntitlement(req.user.id, Number(product.type), Number(product.ref_id))
    if (owned) throw badRequest('你已拥有该权益')
  }
  const order = await db.transaction(async conn => payments.createOrder(conn, req.user, product, Number(product.price)))
  ok(res, {
    id: order.id,
    orderNo: order.orderNo,
    productId: Number(product.id),
    amount: Number(product.price),
    status: 0
  })
}))

router.post('/orders/:orderNo/pay', authRequired, asyncHandler(async (req, res) => {
  if (!config.mockPay) throw badRequest('当前环境未开启模拟支付，请接入微信支付')
  const result = await db.transaction(async conn => {
    const [rows] = await conn.query(
      'SELECT * FROM weChat_order WHERE order_no = ? AND user_id = ? FOR UPDATE',
      [String(req.params.orderNo), req.user.id]
    )
    const order = rows[0]
    if (!order) throw notFound('订单不存在')
    if (Number(order.status) === 1) {
      const [entitlements] = await conn.query('SELECT id FROM weChat_entitlement WHERE order_id = ? LIMIT 1', [order.id])
      return { orderNo: order.order_no, alreadyPaid: true, entitlementId: entitlements[0] ? Number(entitlements[0].id) : null }
    }
    if (Number(order.status) !== 0) throw badRequest('订单状态不可支付')
    const paid = await payments.payOrder(conn, req.user, order)
    return { orderNo: order.order_no, paid: true, expireAt: paid.expireAt }
  })
  ok(res, result)
}))

router.post('/pay/notify', asyncHandler(async (req, res) => {
  // 真实微信支付需要商户证书/APIv3 密钥验签与解密；未配置时不接受回调
  const certConfigured = !!(process.env.WXPAY_MCH_ID && process.env.WXPAY_API_V3_KEY)
  if (!certConfigured) {
    return res.status(501).json({ code: 501, msg: '微信支付回调未配置', data: null })
  }
  res.status(501).json({ code: 501, msg: '请按微信支付 APIv3 文档补充验签实现', data: null })
}))

router.get('/entitlements', authRequired, asyncHandler(async (req, res) => {
  const rows = await db.query(
    `SELECT e.id, e.type, e.ref_id, e.start_at, e.expire_at, e.status,
            p.title AS product_title, c.title AS course_title, v.title AS video_title
       FROM weChat_entitlement e
       LEFT JOIN weChat_order o ON o.id = e.order_id
       LEFT JOIN weChat_product p ON p.id = o.product_id
       LEFT JOIN weChat_course c ON c.id = e.ref_id AND e.type = 2
       LEFT JOIN weChat_video v ON v.id = e.ref_id AND e.type = 3
      WHERE e.user_id = ? AND e.status = 1
        AND (e.expire_at IS NULL OR e.expire_at > NOW())
      ORDER BY e.created_at DESC`,
    [req.user.id]
  )
  ok(res, rows.map(r => ({
    id: Number(r.id),
    type: Number(r.type),
    typeText: Number(r.type) === 1 ? 'VIP' : Number(r.type) === 2 ? '系列' : '单视频',
    refId: Number(r.ref_id),
    title: Number(r.type) === 1 ? '全站 VIP' : (r.course_title || r.video_title || r.product_title || ''),
    startAt: r.start_at,
    expireAt: r.expire_at || null
  })))
}))

module.exports = router
