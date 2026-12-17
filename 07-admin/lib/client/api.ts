export const BASE = '/admin';

export type ApiResult<T = any> = T;

export async function backendApi<T = any>(path: string, options: { method?: string; body?: any; headers?: Record<string, string> } = {}): Promise<T> {
  const method = options.method || 'GET';
  const headers: Record<string, string> = { Accept: 'application/json', ...(options.headers || {}) };
  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    if (options.body instanceof FormData) {
      body = options.body;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
  }
  const res = await fetch(`${BASE}/api/backend${path}`, { method, headers, body, credentials: 'include', cache: 'no-store' });
  let json: any = null;
  try { json = await res.json(); } catch { json = null; }
  if (res.status === 401) {
    throw new Error(json?.msg || '未登录或会话已失效');
  }
  if (!res.ok || !json || json.code !== 0) {
    throw new Error(json?.msg || json?.error || `请求失败（HTTP ${res.status}）`);
  }
  return json.data as T;
}

export function mediaUrl(url?: string | null) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/static/edu/')) return `${BASE}/api/media${url.slice('/static/edu'.length)}`;
  if (url.startsWith('/')) return url;
  return `/${url}`;
}

export async function authApi<T = any>(path: string, options: { method?: string; body?: any } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  let body: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const res = await fetch(`${BASE}/api/auth${path}`, { method: options.method || 'GET', headers, body, credentials: 'include', cache: 'no-store' });
  let json: any = null;
  try { json = await res.json(); } catch { json = null; }
  if (!res.ok) {
    const err: any = new Error(json?.error || '请求失败');
    err.code = json?.code;
    err.status = res.status;
    throw err;
  }
  return json as T;
}

export function formatDate(value?: string | null) {
  if (!value) return '';
  return String(value).replace('T', ' ').slice(0, 16);
}

export function formatSeconds(total?: number | null) {
  const t = Math.max(0, Math.floor(Number(total) || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${h ? p(h) + ':' : ''}${p(m)}:${p(s)}`;
}

export function gradeName(grade?: number | null) {
  const map: Record<number, string> = { 1: '一年级', 2: '二年级', 3: '三年级', 4: '四年级', 5: '五年级', 6: '六年级', 7: '七年级', 8: '八年级', 9: '九年级', 10: '高一', 11: '高二', 12: '高三' };
  return grade ? (map[Number(grade)] || `${grade}年级`) : '';
}
