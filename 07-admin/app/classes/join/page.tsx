'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { backendApi } from '@/lib/client/api';

export default function JoinClassPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && user && Number(user.role) !== 1) {
    return <div className="card">只有学生账号可以加入班级。<Link className="btn btn-light btn-sm" style={{ marginLeft: 10 }} href={`/classes`}>返回</Link></div>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = code.trim().toUpperCase();
    if (v.length !== 6) { setMsg('请输入 6 位邀请码'); return; }
    setBusy(true); setMsg('');
    try {
      const res = await backendApi<any>('/classes/join', { method: 'POST', body: { inviteCode: v } });
      router.push(`/classes/${res.classId}`);
    } catch (err: any) { setMsg(err.message || '加入失败'); setBusy(false); }
  }

  return (
    <div>
      <div className="page-head"><div><h1>加入班级</h1><p>输入老师提供的 6 位班级邀请码</p></div><Link className="btn btn-light btn-sm" href={`/classes`}>返回</Link></div>
      <form className="card" onSubmit={submit}>
        <div className="field"><label>班级邀请码</label><input className="input" value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={8} placeholder="例如 DEMO01" /></div>
        {msg ? <div className="error-text" style={{ marginBottom: 10 }}>{msg}</div> : null}
        <button className="btn" type="submit" disabled={busy}>{busy ? '加入中…' : '加入班级'}</button>
      </form>
    </div>
  );
}
