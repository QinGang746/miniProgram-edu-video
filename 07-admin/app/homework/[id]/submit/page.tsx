'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { backendApi } from '@/lib/client/api';

export default function HomeworkSubmitPage() {
  const params = useParams<{ id: string }>();
  const { user, loading } = useAuth();
  const id = Number(params?.id);
  const [hw, setHw] = useState<any>(null);
  const [content, setContent] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    if (!id || !user) return;
    backendApi<any>(`/homework/${id}`).then(d => { setHw(d); setContent(d.mySubmission?.content || ''); }).catch(e => setMsg(e.message));
  }, [id, user]);
  useEffect(() => { if (!loading && user) load(); }, [load, loading, user]);

  if (user && Number(user.role) !== 1) {
    return <div className="card">仅学生账号可以提交作业。<Link className="btn btn-light btn-sm" style={{ marginLeft: 10 }} href={`/homework/${id}`}>返回作业详情</Link></div>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) { setMsg('请填写作业内容'); return; }
    try {
      await backendApi(`/homework/${id}/submit`, { method: 'POST', body: { content: content.trim(), images: [] } });
      setMsg('提交成功');
    } catch (err: any) { setMsg(err.message || '提交失败'); }
  }

  return (
    <div>
      <div className="page-head"><div><h1>提交作业</h1><p>{hw?.title || ''}</p></div><Link className="btn btn-light btn-sm" href={`/homework/${id}`}>返回详情</Link></div>
      {msg ? <div className="card small">{msg}</div> : null}
      <form className="card" onSubmit={submit}>
        <div className="field">
          <label>作业内容</label>
          <textarea className="input" rows={8} value={content} onChange={e => setContent(e.target.value)} placeholder="写下你的答案或想对老师说的话…" />
        </div>
        <button className="btn" type="submit">提交作业</button>
      </form>
    </div>
  );
}
