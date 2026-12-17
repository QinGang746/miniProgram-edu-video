'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, gradeName } from '@/lib/client/api';

export default function CoursesPage() {
  const { user, loading } = useAuth();
  const [grades, setGrades] = useState<any[]>([]);
  const [grade, setGrade] = useState(8);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [subjectId, setSubjectId] = useState(0);
  const [courses, setCourses] = useState<any[]>([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (loading || !user) return;
    const g = Number(user.grade) || Number(sessionStorage.getItem('admin_course_grade')) || 8;
    setGrade(g);
    setSubjectId(Number(sessionStorage.getItem('admin_course_subject')) || 0);
    backendApi<any[]>('/grades').then(list => {
      setGrades(list);
      if (!list.some(x => Number(x.grade) === g)) { setGrade(8); }
    }).catch(() => {});
  }, [user, loading]);

  useEffect(() => {
    if (loading || !user) return;
    const params = new URLSearchParams();
    params.set('grade', String(grade));
    if (subjectId) params.set('subjectId', String(subjectId));
    Promise.all([
      backendApi<any[]>(`/grades/${grade}/subjects`).catch(() => []),
      backendApi<any[]>(`/courses?${params.toString()}`),
    ]).then(([subs, list]) => {
      setSubjects(subs);
      setCourses(list);
      setErr('');
    }).catch(e => setErr(e.message));
  }, [grade, subjectId, user, loading]);

  function changeGrade(g: number) {
    setGrade(g); setSubjectId(0);
    try { sessionStorage.setItem('admin_course_grade', String(g)); sessionStorage.removeItem('admin_course_subject'); } catch {}
  }
  function changeSubject(id: number) {
    setSubjectId(id);
    try { sessionStorage.setItem('admin_course_subject', String(id)); } catch {}
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>课程中心</h1><p>按年级和学科浏览课程</p></div>
        <select className="input" style={{ width: 140 }} value={grade} onChange={e => changeGrade(Number(e.target.value))}>
          {(grades.length ? grades : [8]).map((g: any) => <option key={g.grade} value={g.grade}>{g.name || gradeName(g.grade)}</option>)}
        </select>
      </div>
      <div className="tabs">
        <button type="button" className={`tab${subjectId === 0 ? ' active' : ''}`} onClick={() => changeSubject(0)}>全部</button>
        {subjects.map((s: any) => (
          <button key={s.id} type="button" className={`tab${subjectId === Number(s.id) ? ' active' : ''}`} onClick={() => changeSubject(Number(s.id))}>{s.name}</button>
        ))}
      </div>
      {err ? <div className="card error-text">{err}</div> : null}
      <div className="grid grid-3">
        {courses.map((c: any) => (
          <Link key={c.id} className="card" href={`/courses/${c.id}`}>
            <div className="row-between"><h2 className="card-title" style={{ margin: 0, fontSize: 15 }}>{c.title}</h2><span className="badge blue">{c.subjectName || gradeName(c.grade)}</span></div>
            <p className="small muted" style={{ minHeight: 36 }}>{c.intro || '暂无简介'}</p>
            <div className="row-between small muted">
              <span>{c.teacherName} · {c.videoCount ?? 0} 节视频</span>
              <span className="badge gray">{gradeName(c.grade)}</span>
            </div>
          </Link>
        ))}
      </div>
      {!courses.length && !err ? <div className="card empty">该年级/学科暂无课程</div> : null}
    </div>
  );
}
