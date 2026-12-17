'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatSeconds } from '@/lib/client/api';

export default function AccountPage() {
  const { user, refresh, loading } = useAuth();
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (user) setPhone(user.phone || ''); }, [user]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const v = phone.trim();
    if (v && !/^1[3-9]\d{9}$/.test(v.replace(/[\s-]/g, '').replace(/^\+?86/, ''))) { setMsg('请输入正确的 11 位手机号'); return; }
    setBusy(true); setMsg('');
    try {
      await backendApi('/user/me', { method: 'PUT', body: { phone: v } });
      await refresh();
      setMsg(v ? '手机号已保存' : '已解绑手机号');
    } catch (err: any) { setMsg(err.message || '保存失败'); }
    finally { setBusy(false); }
  }

  if (loading || !user) return <div>加载中…</div>;
  return (
    <div>
      <div className="page-head"><div><h1>账号资料</h1><p>后台管理系统的登录账号信息</p></div></div>
      {msg ? <div className="card small">{msg}</div> : null}
      <div className="card">
        <table className="table">
          <tbody>
            <tr><th style={{ width: 130 }}>用户名</th><td><b>{user.username}</b> <span className="small muted">（系统分配 u+ID，暂不可修改）</span></td></tr>
            <tr><th>昵称</th><td>{user.nickname || '未设置'}</td></tr>
            <tr><th>角色</th><td>{user.roleName}</td></tr>
            <tr><th>手机号</th><td>{user.phone ? `${user.phone}（${user.phoneVerified ? '已微信验证' : '手动绑定'}）` : '未绑定'}</td></tr>
          </tbody>
        </table>
      </div>
      <form className="card" onSubmit={save}>
        <div className="card-title">绑定 / 更换手机号</div>
        <p className="small muted">绑定后可使用「手机号 + 登录验证码」登录后台；多个账号允许绑定同一手机号，系统会通过验证码匹配对应账号。本期为手动绑定，后续支持微信手机号快速验证。</p>
        <div className="field"><label>手机号（留空表示解绑）</label><input className="input" value={phone} onChange={e => setPhone(e.target.value)} placeholder="请输入 11 位手机号" maxLength={11} /></div>
        <button className="btn" type="submit" disabled={busy}>{busy ? '保存中…' : '保存手机号'}</button>
      </form>
      <div className="card small muted">当前阅读时长余额：{formatSeconds(0)}</div>
    </div>
  );
}
