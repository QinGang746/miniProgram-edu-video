'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate } from '@/lib/client/api';

export default function SubmissionsPage() {
  const params = useParams<{ id: string }>();
  const { user, viewRole, loading } = useAuth();
  const homeworkId = Number(params?.id);
  const [list, setList] = useState<any[]>([]);
  const [values, setValues] = useState<Record<number, { score: string; comment: string }>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const res = await backendApi<any>(`/homework/${homeworkId}/submissions?page=1&pageSize=100`);
      setList(res.list || []);
    } catch (e: any) { setMsg(e.message); }
  }

  useEffect(() => { if (!loading && user && homeworkId) void load(); }, [loading, user, homeworkId]);

  if (user && viewRole !== 'teacher') return <div className="card">请切换到老师模式后查看与批改提交。</div>;

  async function grade(sid: number) {
    const val = values[sid] || { score: '', comment: '' };
    const score = Number(val.score);
    if (!Number.isFinite(score) || score < 0 || score > 100) { setMsg('请输入 0-100 的分数'); return; }
    setBusy(true); setMsg('');
    try {
      await backendApi(`/homework/submissions/${sid}/grade`, { method: 'POST', body: { score, comment: val.comment || '已批改' } });
      setMsg('批改已保存'); await load();
    } catch (e: any) { setMsg(e.message || '保存失败'); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <div className="page-head"><div><h1>批改提交</h1><p>作业编号 {homeworkId}</p></div><Link className="btn btn-light btn-sm" href={`/homework/${homeworkId}`}>返回作业详情</Link></div>
      {msg ? <div className="card small">{msg}</div> : null}
      <div className="list">
        {list.map((s: any) => {
          const val = values[s.id] || { score: s.score != null ? String(s.score) : '', comment: s.comment || '' };
          return (
            <div key={s.id} className="list-item">
              <div className="row-between wrap">
                <div className="list-main"><b>{s.studentName || '学生'}</b><span>{formatDate(s.submittedAt)} 提交</span></div>
                {Number(s.status) === 1 ? <span className="badge green">已批改 {s.score != null ? `${s.score} 分` : ''}</span> : <span className="badge orange">待批改</span>}
              </div>
              <div className="pre mt-8">{s.content || '（无文字内容）'}</div>
              {s.comment ? <div className="small muted mt-8">评语：{s.comment}</div> : null}
              <div className="row wrap mt-12">
                <input className="input" style={{ width: 130 }} type="number" placeholder="分数 0-100" value={val.score} onChange={e => setValues(prev => ({ ...prev, [s.id]: { ...val, score: e.target.value } }))} />
                <input className="input" style={{ flex: 1, minWidth: 160 }} placeholder="评语" value={val.comment} onChange={e => setValues(prev => ({ ...prev, [s.id]: { ...val, comment: e.target.value } }))} />
                <button className="btn btn-sm" type="button" disabled={busy} onClick={() => grade(s.id)}>{Number(s.status) === 1 ? '修改批改' : '保存批改'}</button>
              </div>
            </div>
          );
        })}
        {!list.length ? <div className="empty">还没有学生提交</div> : null}
      </div>
    </div>
  );
}
