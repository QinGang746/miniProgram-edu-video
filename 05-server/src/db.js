const mysql = require('mysql2/promise')
const config = require('./config')

const pool = mysql.createPool(config.db)

async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params)
  return rows
}

async function one(sql, params = []) {
  const rows = await query(sql, params)
  return rows[0] || null
}

async function transaction(fn) {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (err) {
    try { await conn.rollback() } catch (_) { /* ignore */ }
    throw err
  } finally {
    conn.release()
  }
}

async function health() {
  const row = await one('SELECT 1 AS ok')
  return !!row && row.ok === 1
}

module.exports = { pool, query, one, transaction, health }
