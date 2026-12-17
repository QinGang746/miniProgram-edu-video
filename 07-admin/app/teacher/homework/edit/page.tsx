'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { backendApi } from '@/lib/client/api';

export default function HomeworkEditPage() {
  const { user, viewRole, loading } = useAuth();
  const router = useRouter();
  const search = useSearchParams();
  const editId = search.get('id');
  const presetClassId = search.get('classId');
  const [classes, setClasses] = useState<any[]>([]);
  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [deadline, setDeadline] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    backendApi<any[]>('/classes').then(list => {
      setClasses(list);
      const preset = Number(presetClassId) || (editId ? null : Number(list[0]?.id));
      if (preset) setClassId(String(preset));
      else if (list[0]) setClassId(String(list[0].id));
    }).catch(e => setMsg(e.message));
  }, [user, loading, presetClassId, editId]);

  useEffect(() => {
    if (!editId || loading || !user) return;
    backendApi<any>(`/homework/${editId}`).then(hw => {
      setTitle(hw.title || ''); setContent(hw.content || ''); setDeadline(hw.deadline || ''); setClassId(String(hw.classId || ''));
    }).catch(e => setMsg(e.message));
  }, [editId, loading, user]);

  if (user && viewRole !== 'teacher') {
    return <div className="card">请切换到老师模式后使用布置作业。<Link className="btn btn-light btn-sm" style={{ marginLeft: 10 }} href={`/homework`}>返回</Link></div>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) { setMsg('请填写作业标题和要求'); return; }
    setBusy(true); setMsg('');
    try {
      if (editId) {
        await backendApi(`/homework/${editId}`, { method: 'PUT', body: { title: title.trim(), content: content.trim(), deadline: deadline || null } });
      } else {
        if (!classId) { setMsg('请先创建班级'); setBusy(false); return; }
        await backendApi('/homework', { method: 'POST', body: { classId: Number(classId), title: title.trim(), content: content.trim(), deadline: deadline || null, status: 1 } });
      }
      router.push('/homework');
    } catch (err: any) { setMsg(err.message || '保存失败'); setBusy(false); }
  }

  return (
    <div>
      <div className="page-head"><div><h1>{editId ? '编辑作业' : '布置作业'}</h1><p>只有所选班级的学生能看到并提交这份作业</p></div><Link className="btn btn-light btn-sm" href={`/homework`}>返回</Link></div>
      {msg ? <div className="card error-text">{msg}</div> : null}
      <form className="card" onSubmit={submit}>
        {!editId ? (
          <div className="field">
            <label>布置班级</label>
            <select className="input" value={classId} onChange={e => setClassId(e.target.value)}>
              {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}（{c.memberCount || 0} 人）</option>)}
            </select>
          </div>
        ) : null}
        <div className="field"><label>作业标题</label><input className="input" value={title} onChange={e => setTitle(e.target.value)} placeholder="例如：一次函数课后练习" /></div>
        <div className="field"><label>截止时间（可留空）</label><input className="input" type="datetime-local" value={deadline ? deadline.replace(' ', 'T').slice(0, 16) : ''} onChange={e => setDeadline(e.target.value ? e.target.value.replace('T', ' ') + ':00' : '')} /></div>
        <div className="field"><label>作业要求</label><textarea className="input" rows={7} value={content} onChange={e => setContent(e.target.value)} placeholder="写清题目范围、提交方式、注意事项…" /></div>
        <button className="btn" type="submit" disabled={busy}>{busy ? '保存中…' : (editId ? '保存修改' : '发布作业')}</button>
      </form>
    </div>
  );
}
