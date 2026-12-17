'use client';
import { useCallback, useEffect, useState } from 'react';
import { backendApi } from '@/lib/client/api';

export default function LoginCodePage() {
  const [info, setInfo] = useState<any>(null);
  const [remaining, setRemaining] = useState(0);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    backendApi<any>('/auth/login-code').then(data => {
      setInfo(data); setRemaining(Number(data.remainingSeconds) || 0); setErr('');
    }).catch(e => setErr(e.message || '获取失败'));
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const id = setInterval(() => {
      setRemaining(prev => {
        if (prev <= 1) { load(); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [load]);

  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');

  return (
    <div>
      <div className="page-head"><div><h1>登录验证码</h1><p>与小程序「我的 → 登录验证码」为同一验证码，每 10 分钟自动刷新</p></div></div>
      {err ? <div className="card error-text">{err}</div> : null}
      <div className="card" style={{ textAlign: 'center' }}>
        <div className="small muted">我的登录验证码</div>
        <div className="code-box">{info?.displayCode || '--- ---'}</div>
        <div className="small muted">{remaining > 0 ? `${mm}:${ss} 后自动刷新` : '正在刷新…'}</div>
        <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
          <button type="button" className="btn btn-light btn-sm" onClick={() => { if (info?.code) { navigator.clipboard?.writeText(info.code); } }}>复制验证码</button>
          <button type="button" className="btn btn-light btn-sm" onClick={load}>重新获取</button>
        </div>
      </div>
      <div className="card small muted">
        使用说明：在任意设备打开后台登录页，输入「用户名或已绑定手机号」+ 上方 6 位验证码登录。验证码仅本人可见，请勿转发他人。
      </div>
    </div>
  );
}
