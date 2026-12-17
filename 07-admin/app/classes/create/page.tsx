'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, gradeName } from '@/lib/client/api';

export default function CreateClassPage() {
  const { user, viewRole, loading } = useAuth();
  const router = useRouter();
  const [grades, setGrades] = useState<any[]>([]);
  const [grade, setGrade] = useState(8);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [name, setName] = useState('');
  const [intro, setIntro] = useState('');
  const [notice, setNotice] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    const allGrades = Array.from({ length: 12 }, (_, i) => ({ grade: i + 1, name: gradeName(i + 1) }));
    Promise.all([
      backendApi<any[]>('/grades').catch(() => allGrades),
      user.role === 2 ? backendApi<number[]>('/teacher/grades').catch(() => []) : Promise.resolve([]),
      user.role === 9 ? backendApi<number[]>('/teacher/grades').catch(() => []) : Promise.resolve([]),
    ]).then(([gl, tg, ag]) => {
      const allowed = user.role === 9 ? allGrades.map(g => g.grade) : (tg.length ? tg : ag.length ? ag : allGrades.slice(6, 9).map(g => g.grade));
      const opts = gl.filter((g: any) => allowed.indexOf(Number(g.grade)) > -1);
      setGrades(opts.length ? opts : allGrades);
      if (opts.length) setGrade(Number(opts[0].grade));
    }).catch(() => setGrades(allGrades));
  }, [user, loading]);

  useEffect(() => {
    if (!grade) return;
    backendApi<any[]>(`/grades/${grade}/subjects`).then(list => {
      setSubjects(list);
      setSubjectId(list[0] ? String(list[0].id) : '');
    }).catch(() => setSubjects([]));
  }, [grade]);

  if (user && viewRole !== 'teacher') {
    return <div className="card">请切换到老师模式后再创建班级。<Link className="btn btn-light btn-sm" style={{ marginLeft: 10 }} href={`/classes`}>返回</Link></div>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setMsg('请填写班级名称'); return; }
    setBusy(true); setMsg('');
    try {
      const res = await backendApi<any>('/classes', { method: 'POST', body: { name: name.trim(), grade, subjectId: subjectId ? Number(subjectId) : null, intro, notice } });
      router.push(`/classes/${res.id}`);
    } catch (err: any) { setMsg(err.message || '创建失败'); setBusy(false); }
  }

  return (
    <div>
      <div className="page-head"><div><h1>创建班级</h1><p>老师只能创建任教年级的班级，管理员可选择 1-12 年级</p></div><Link className="btn btn-light btn-sm" href={`/classes`}>返回</Link></div>
      {msg ? <div className="card error-text">{msg}</div> : null}
      <form className="card" onSubmit={submit}>
        <div className="field"><label>班级名称</label><input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="例如：初二（3）班数学" /></div>
        <div className="grid grid-2">
          <div className="field">
            <label>年级</label>
            <select className="input" value={grade} onChange={e => setGrade(Number(e.target.value))}>
              {grades.map((g: any) => <option key={g.grade} value={g.grade}>{g.name || gradeName(g.grade)}</option>)}
            </select>
          </div>
          <div className="field">
            <label>学科</label>
            <select className="input" value={subjectId} onChange={e => setSubjectId(e.target.value)}>
              <option value="">不限</option>
              {subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        </div>
        <div className="field"><label>班级简介</label><input className="input" value={intro} onChange={e => setIntro(e.target.value)} /></div>
        <div className="field"><label>班级公告</label><textarea className="input" rows={3} value={notice} onChange={e => setNotice(e.target.value)} /></div>
        <button className="btn" type="submit" disabled={busy}>{busy ? '创建中…' : '创建班级'}</button>
      </form>
    </div>
  );
}
