/* eslint-disable no-console */
const fs = require('fs')
const path = require('path')
const mysql = require('mysql2/promise')
const config = require('../src/config')

async function runSql(file, withDatabase) {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', file), 'utf8')
  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: withDatabase ? config.db.database : undefined,
    charset: 'utf8mb4',
    multipleStatements: true
  })
  try {
    await conn.query(sql)
    console.log(`OK: ${file}`)
  } finally {
    await conn.end()
  }
}

async function main() {
  const action = process.argv[2]
  if (action === 'init') return runSql('edu-01-建库建表.sql', false)
  if (action === 'seed') return runSql('edu-02-演示数据.sql', true)
  console.error('用法：node scripts/db.js init|seed')
  process.exit(1)
}

main().catch(err => {
  console.error('[db]', err && err.message ? err.message : err)
  process.exit(1)
})
