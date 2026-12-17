'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, gradeName } from '@/lib/client/api';

export default function PlanPage() {
  const { user, loading } = useAuth();
  const [data, setData] = useState<any>(null);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ subjectId: '', targetScore: '90', targetDate: '2027-01-15', dailyMinutes: '60', weeklyVideos: '5', grade: '8' });
  const [busy, setBusy] = useState(false);

  const load = () => {
    backendApi<any>('/study-plan').then(d => {
      setData(d);
      if (d.plan) setForm({
        subjectId: d.plan.subjectId ? String(d.plan.subjectId) : '', targetScore: String(d.plan.targetScore),
        targetDate: d.plan.targetDate || '', dailyMinutes: String(d.plan.dailyMinutes), weeklyVideos: String(d.plan.weeklyVideos), grade: String(d.plan.grade),
      });
    }).catch(e => setMsg(e.message));
  };

  useEffect(() => { if (!loading && user) load(); }, [loading, user]);
  useEffect(() => {
    const g = Number(form.grade) || Number(user?.grade) || 8;
    backendApi<any[]>(`/grades/${g}/subjects`).then(list => {
      setSubjects(list);
      if (!form.subjectId && list[0]) setForm(f => ({ ...f, subjectId: String(list[0].id) }));
    }).catch(() => {});
  }, [form.grade, user]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      const payload = {
        subjectId: Number(form.subjectId) || null, targetScore: Number(form.targetScore), targetDate: form.targetDate || null,
        dailyMinutes: Number(form.dailyMinutes), weeklyVideos: Number(form.weeklyVideos), grade: Number(form.grade || user?.grade || 8),
      };
      if (data?.plan?.id) await backendApi(`/study-plan/${data.plan.id}`, { method: 'PUT', body: payload });
      else await backendApi('/study-plan', { method: 'POST', body: payload });
      setMsg('学习计划已保存');
      load();
    } catch (err: any) { setMsg(err.message || '保存失败'); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <div className="page-head"><div><h1>学习计划</h1><p>设定目标分数与学习节奏</p></div></div>
      {msg ? <div className="card small">{msg}</div> : null}
      {data?.plan ? (
        <div className="card">
          <div className="row wrap">
            <span className="badge blue">目标 {data.plan.targetScore} 分</span>
            <span className="badge green">当前 {data.progress?.currentScore ?? 0} 分</span>
            <span className="badge gray">本周视频 {data.progress?.weeklyVideosDone || 0}/{data.plan.weeklyVideos}</span>
            <span className="badge gray">目标日期 {data.plan.targetDate || '-'}</span>
          </div>
        </div>
      ) : null}
      <form className="card" onSubmit={save}>
        <div className="grid grid-2">
          <div className="field">
            <label>学习年级</label>
            <select className="input" value={form.grade} onChange={e => setForm({ ...form, grade: e.target.value, subjectId: '' })}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(g => <option key={g} value={g}>{gradeName(g)}</option>)}
            </select>
          </div>
          <div className="field">
            <label>学科</label>
            <select className="input" value={form.subjectId} onChange={e => setForm({ ...form, subjectId: e.target.value })}>
              {subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="field"><label>目标分数</label><input className="input" type="number" value={form.targetScore} onChange={e => setForm({ ...form, targetScore: e.target.value })} /></div>
          <div className="field"><label>目标日期</label><input className="input" type="date" value={form.targetDate} onChange={e => setForm({ ...form, targetDate: e.target.value })} /></div>
          <div className="field"><label>每日时长（分钟）</label><input className="input" type="number" value={form.dailyMinutes} onChange={e => setForm({ ...form, dailyMinutes: e.target.value })} /></div>
          <div className="field"><label>每周视频（节）</label><input className="input" type="number" value={form.weeklyVideos} onChange={e => setForm({ ...form, weeklyVideos: e.target.value })} /></div>
        </div>
        <button className="btn" type="submit" disabled={busy}>{busy ? '保存中…' : '保存学习计划'}</button>
      </form>
    </div>
  );
}
