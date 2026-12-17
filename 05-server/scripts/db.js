/* eslint-disable no-console */
const fs = require('fs')
const path = require('path')
const mysql = require('mysql2/promise')
const config = require('../src/config')

const SQL_DIR = path.join(__dirname, '..', '..', '03-sql')

async function runSql(file, withDatabase) {
  const sql = fs.readFileSync(path.join(SQL_DIR, file), 'utf8')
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

function listTopLevelSql() {
  if (!fs.existsSync(SQL_DIR)) throw new Error('SQL 目录不存在：' + SQL_DIR)
  return fs.readdirSync(SQL_DIR, { withFileTypes: true })
    .filter(e => e.isFile() && e.name.toLowerCase().endsWith('.sql'))
    .map(e => e.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

// 本地一键部署：执行 03-sql 顶层全部 .sql（按文件名排序，忽略子目录如 已执行/）
async function upgradeAll() {
  const files = listTopLevelSql()
  if (!files.length) throw new Error('03-sql 顶层没有 .sql 文件：' + SQL_DIR)
  console.log(`[sql] 目录：${SQL_DIR}`)
  console.log(`[sql] 顶层 SQL：${files.length} 个（子目录忽略）`)
  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    charset: 'utf8mb4',
    multipleStatements: true
  })
  try {
    const dbName = String(config.db.database || 'weChat_edu').replace(/`/g, '')
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`)
    await conn.query(`USE \`${dbName}\``)
    for (const file of files) {
      const sql = fs.readFileSync(path.join(SQL_DIR, file), 'utf8')
      console.log(`[RUN ] ${file}`)
      await conn.query(sql)
      console.log(`[OK  ] ${file}`)
    }
    console.log(`[sql] 全部执行完成：${files.length} 个文件`)
  } finally {
    await conn.end()
  }
}

async function main() {
  const action = process.argv[2]
  if (action === 'init') return runSql('edu-01-建库建表.sql', false)
  if (action === 'seed') return runSql('edu-02-演示数据.sql', true)
  if (action === 'upgrade') return upgradeAll()
  console.error('用法：node scripts/db.js init|seed|upgrade')
  process.exit(1)
}

main().catch(err => {
  console.error('[db]', err && err.message ? err.message : err)
  process.exit(1)
})
