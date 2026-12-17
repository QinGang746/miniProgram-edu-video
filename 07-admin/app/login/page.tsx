'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authApi, BASE } from '@/lib/client/api';

export default function LoginPage() {
  const router = useRouter();
  const [account, setAccount] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!account.trim()) { setError('请输入用户名或手机号'); return; }
    if (!/^\d{6}$/.test(code.trim())) { setError('请输入 6 位验证码'); return; }
    setLoading(true);
    try {
      await authApi('/login', { method: 'POST', body: { account: account.trim(), code: code.trim() } });
      router.replace('/');
    } catch (err: any) {
      setError(err?.message || '登录失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="row">
          <span className="brand-logo" style={{ width: 40, height: 40, fontSize: 18 }}>微</span>
          <div>
            <b style={{ fontSize: 16 }}>微课学堂</b>
            <div className="small muted">后台管理系统</div>
          </div>
        </div>
        <h1>登录后台</h1>
        <p className="muted small" style={{ margin: '0 0 18px' }}>学生 / 老师 / 管理员通用入口</p>
        <div className="field">
          <label>用户名 / 手机号</label>
          <input className="input" value={account} onChange={e => setAccount(e.target.value)} placeholder="如 u1 或 13800138000" autoComplete="username" />
        </div>
        <div className="field">
          <label>6 位验证码</label>
          <input className="input" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="请输入小程序中显示的 6 位验证码" inputMode="numeric" maxLength={6} autoComplete="one-time-code" />
        </div>
        {error ? <div className="error-text" style={{ marginBottom: 10 }}>{error}</div> : null}
        <button className="btn btn-block" type="submit" disabled={loading}>{loading ? '登录中…' : '登录'}</button>
        <div className="note">
          验证码获取方式：打开小程序 →「我的」→「登录验证码」，个人专属 6 位数字，每 10 分钟刷新一次。<br />
          用户名可在小程序「我的 → 账号资料」查看（形如 u10001），手机号需先在账号资料中手动绑定。
        </div>
      </form>
    </div>
  );
}
