const { nowText, addDays } = require('../utils/date')
const { orderNo } = require('../utils/ids')

async function grantEntitlement(conn, userId, type, refId, orderId, expireAt) {
  const [rows] = await conn.query(
    'SELECT * FROM weChat_entitlement WHERE user_id = ? AND type = ? AND ref_id = ? LIMIT 1',
    [userId, type, refId || 0]
  )
  const existing = rows[0]
  if (existing) {
    await conn.query(
      'UPDATE weChat_entitlement SET order_id = ?, start_at = ?, expire_at = ?, status = 1 WHERE id = ?',
      [orderId || existing.order_id || null, nowText(), expireAt || null, existing.id]
    )
    return existing.id
  }
  const [result] = await conn.query(
    `INSERT INTO weChat_entitlement (user_id, type, ref_id, order_id, start_at, expire_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    [userId, type, refId || 0, orderId || null, nowText(), expireAt || null, nowText()]
  )
  return result.insertId
}

async function activateVip(conn, userId, days) {
  const [rows] = await conn.query('SELECT vip_expire_at FROM weChat_user WHERE id = ? FOR UPDATE', [userId])
  const current = rows[0] && rows[0].vip_expire_at ? new Date(String(rows[0].vip_expire_at).replace(/-/g, '/')) : null
  const base = current && current.getTime() > Date.now() ? current : new Date()
  const expire = addDays(base, Number(days || 30))
  const expireText = nowText(expire)
  await conn.query('UPDATE weChat_user SET vip_expire_at = ?, updated_at = ? WHERE id = ?', [expireText, nowText(), userId])
  return expireText
}

async function createOrder(conn, user, product, amount) {
  const no = orderNo(user.id)
  const now = nowText()
  const [result] = await conn.query(
    `INSERT INTO weChat_order
      (order_no, user_id, product_id, product_type, ref_id, amount, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [no, user.id, product.id, product.type, product.ref_id || 0, amount, now, now]
  )
  return { id: result.insertId, orderNo: no }
}

async function payOrder(conn, user, order) {
  const now = nowText()
  await conn.query(
    'UPDATE weChat_order SET status = 1, paid_at = ?, updated_at = ? WHERE id = ? AND user_id = ? AND status = 0',
    [now, now, order.id, user.id]
  )
  const type = Number(order.product_type)
  let expireAt = null
  if (type === 1) {
    const [products] = await conn.query('SELECT duration_days FROM weChat_product WHERE id = ?', [order.product_id])
    expireAt = await activateVip(conn, user.id, products[0] ? products[0].duration_days : 30)
  }
  await grantEntitlement(conn, user.id, type, order.ref_id, order.id, expireAt)
  return { expireAt }
}

module.exports = { grantEntitlement, activateVip, createOrder, payOrder }
