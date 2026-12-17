import mysql from 'mysql2/promise';

const g = globalThis as unknown as { __eduPool?: mysql.Pool };

export const pool =
  g.__eduPool ??
  (g.__eduPool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'weChat_edu',
    charset: 'utf8mb4',
    connectionLimit: 10,
    dateStrings: true,
  }));

// 只用于 SELECT
export async function query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const [rows] = await pool.query(sql, params);
  return rows as T[];
}

// 写操作（INSERT/UPDATE/DELETE）
export async function execute(sql: string, params: any[] = []) {
  const [result] = await pool.query(sql, params);
  return result as mysql.ResultSetHeader;
}
