'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate } from '@/lib/client/api';

export default function HomeworkDetailPage() {
  const params = useParams<{ id: string }>();
  const { user, viewRole, loading } = useAuth();
  const id = Number(params?.id);
  const [hw, setHw] = useState<any>(null);
  const [subs, setSubs] = useState<any[]>([]);
  const [content, setContent] = useState('');
  const [msg, setMsg] = useState('');
  const [scores, setScores] = useState<Record<number, { score: string; comment: string }>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id || !user) return;
    try {
      const data = await backendApi<any>(`/homework/${id}`);
      setHw(data);
      setContent(data.mySubmission?.content || '');
      if (viewRole === 'teacher' && data.canManage) {
        const res = await backendApi<any>(`/homework/${id}/submissions?page=1&pageSize=100`);
        setSubs(res.list || []);
      } else {
        setSubs([]);
      }
      setErr('');
    } catch (e: any) { setErr(e.message); }
  }, [id, user, viewRole]);

  useEffect(() => { if (!loading && user) void load(); }, [load, loading, user]);

  async function submitHomework(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) { setMsg('请填写作业内容'); return; }
    setBusy(true); setMsg('');
    try {
      await backendApi(`/homework/${id}/submit`, { method: 'POST', body: { content: content.trim(), images: [] } });
      setMsg('提交成功');
      await load();
    } catch (e: any) { setMsg(e.message || '提交失败'); }
    finally { setBusy(false); }
  }

  async function grade(sid: number) {
    const val = scores[sid] || { score: '', comment: '' };
    const score = Number(val.score);
    if (!Number.isFinite(score) || score < 0 || score > 100) { setMsg('请输入 0-100 的分数'); return; }
    setBusy(true); setMsg('');
    try {
      await backendApi(`/homework/submissions/${sid}/grade`, { method: 'POST', body: { score, comment: val.comment || '已批改' } });
      setMsg('批改已保存');
      await load();
    } catch (e: any) { setMsg(e.message || '批改失败'); }
    finally { setBusy(false); }
  }

  if (err) return <div className="card error-text">{err}</div>;
  if (!hw) return <div className="empty">加载中…</div>;
  const realStudent = user?.role === 1 && viewRole === 'student';
  const canGrade = viewRole === 'teacher' && hw.canManage;
  const sub = hw.mySubmission;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>{hw.title}</h1>
          <p>{hw.className} · {hw.subjectName || ''} · {hw.teacherName} · 截止 {formatDate(hw.deadline) || '不限'}</p>
        </div>
        <div className="row">
          <Link className="btn btn-light btn-sm" href={`/homework`}>返回作业列表</Link>
          {canGrade ? <Link className="btn btn-light btn-sm" href={`/teacher/homework/${hw.id}/submissions`}>查看提交并批改</Link> : null}
          {canGrade ? <Link className="btn btn-sm" href={`/teacher/homework/edit?id=${hw.id}`}>编辑作业</Link> : null}
        </div>
      </div>
      {msg ? <div className="card small" style={{ marginBottom: 12 }}>{msg}</div> : null}
      <div className="card">
        <div className="card-title">作业要求</div>
        <div className="pre">{hw.content || '无'}</div>
        <div className="row wrap mt-12">
          <span className={`badge ${Number(hw.status) === 1 ? 'green' : 'gray'}`}>{Number(hw.status) === 1 ? '进行中' : '已关闭'}</span>
          {hw.deadlinePassed ? <span className="badge orange">已截止</span> : null}
        </div>
      </div>

      {realStudent ? (
        <div className="card">
          <div className="card-title">我的提交</div>
          {sub ? (
            <>
              <div className="pre">{sub.content || '（无文字内容）'}</div>
              <div className="row wrap mt-12">
                {Number(sub.status) === 1 ? <span className="badge green">已批改 {sub.score != null ? `${sub.score} 分` : ''}</span> : <span className="badge orange">已提交，等待批改</span>}
                {sub.comment ? <span className="small muted">评语：{sub.comment}</span> : null}
              </div>
            </>
          ) : <div className="small muted">还没有提交</div>}
          {(!sub || Number(sub.status) !== 1) ? (
            <form className="mt-12" onSubmit={submitHomework}>
              <div className="field">
                <label>{sub ? '重新提交作业内容' : '提交作业内容'}</label>
                <textarea className="input" rows={6} value={content} onChange={e => setContent(e.target.value)} placeholder="写下你的答题过程、答案或想对老师说的话…" />
              </div>
              <button className="btn" type="submit" disabled={busy}>{busy ? '提交中…' : (sub ? '重新提交' : '提交作业')}</button>
            </form>
          ) : null}
        </div>
      ) : null}

      {canGrade ? (
        <div className="card">
          <div className="card-title">学生提交（{subs.length}） · 已提交 {hw.submittedCount || 0} · 待批改 {hw.pendingCount || 0}</div>
          <div className="list">
            {subs.map((s: any) => {
              const val = scores[s.id] || { score: s.score != null ? String(s.score) : '', comment: s.comment || '' };
              return (
                <div key={s.id} className="list-item">
                  <div className="row-between wrap">
                    <div className="list-main"><b>{s.studentName || '学生'}</b><span>{formatDate(s.submittedAt)} 提交</span></div>
                    {Number(s.status) === 1 ? <span className="badge green">已批改 {s.score != null ? `${s.score} 分` : ''}</span> : <span className="badge orange">待批改</span>}
                  </div>
                  <div className="pre mt-8">{s.content || '（无文字内容）'}</div>
                  {s.comment ? <div className="small muted mt-8">评语：{s.comment}</div> : null}
                  <div className="row wrap mt-12">
                    <input className="input" style={{ width: 130 }} type="number" placeholder="分数 0-100" value={val.score} onChange={e => setScores(prev => ({ ...prev, [s.id]: { ...val, score: e.target.value } }))} />
                    <input className="input" style={{ flex: 1, minWidth: 160 }} placeholder="评语" value={val.comment} onChange={e => setScores(prev => ({ ...prev, [s.id]: { ...val, comment: e.target.value } }))} />
                    <button type="button" className="btn btn-sm" disabled={busy} onClick={() => grade(s.id)}>{Number(s.status) === 1 ? '修改批改' : '保存批改'}</button>
                  </div>
                </div>
              );
            })}
            {!subs.length ? <div className="empty">还没有学生提交</div> : null}
          </div>
        </div>
      ) : null}

      {viewRole === 'admin' && !canGrade ? (
        <div className="card small muted">管理员视角：可查看全部作业详情；批改请在老师模式下操作本人创建的作业，或切换学习模式。</div>
      ) : null}
    </div>
  );
}
