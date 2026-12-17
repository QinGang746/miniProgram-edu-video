'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate } from '@/lib/client/api';

export default function HomeworkListPage() {
  const { user, viewRole, loading } = useAuth();
  const [list, setList] = useState<any[]>([]);
  const [filter, setFilter] = useState('all');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (loading || !user) return;
    backendApi<any>('/homework?page=1&pageSize=100').then(d => {
      let rows = d.list || [];
      if (viewRole === 'teacher' && Number(user.role) === 9) rows = rows.filter((h: any) => Number(h.teacherId) === Number(user.id));
      setList(rows); setErr('');
    }).catch(e => setErr(e.message));
  }, [user, loading, viewRole]);

  if (loading || !user) return <div>加载中…</div>;
  const isTeacher = viewRole === 'teacher';
  const realStudent = Number(user.role) === 1;

  const filtered = list.filter((h: any) => {
    if (filter === 'all') return true;
    if (isTeacher) {
      if (filter === 'published') return Number(h.status) === 1 && !Number(h.pendingCount);
      if (filter === 'pending') return Number(h.status) === 1 && Number(h.pendingCount) > 0;
      if (filter === 'graded') return Number(h.status) === 2 || (Number(h.status) === 1 && !Number(h.pendingCount));
      return true;
    }
    if (filter === 'pending') return h.myStatus == null;
    if (filter === 'submitted') return Number(h.myStatus) === 0;
    if (filter === 'graded') return Number(h.myStatus) === 1;
    return true;
  });

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>{isTeacher ? '作业管理' : viewRole === 'admin' ? '全部作业' : '我的作业'}</h1>
          <p>{viewRole === 'student' && realStudent ? '查看并提交本班作业' : isTeacher ? '布置作业、查看提交并批改' : '平台全部作业（只读）'}</p>
        </div>
        {isTeacher ? <Link className="btn" href={`/teacher/homework/edit`}>布置作业</Link> : null}
      </div>
      <div className="tabs">
        {isTeacher ? (
          <>
            {[['all', '全部'], ['published', '已发布'], ['pending', '待批改'], ['graded', '已批改']].map(([k, n]) => (
              <button key={k} type="button" className={`tab${filter === k ? ' active' : ''}`} onClick={() => setFilter(k)}>{n}</button>
            ))}
          </>
        ) : (
          <>
            {[['all', '全部'], ['pending', '待提交'], ['submitted', '已提交'], ['graded', '已批改']].map(([k, n]) => (
              <button key={k} type="button" className={`tab${filter === k ? ' active' : ''}`} onClick={() => setFilter(k)}>{n}</button>
            ))}
          </>
        )}
      </div>
      {err ? <div className="card error-text">{err}</div> : null}
      <div className="list">
        {filtered.map((h: any) => (
          <Link key={h.id} className="list-item" href={`/homework/${h.id}`}>
            <div className="row-between wrap">
              <div className="list-main"><b>{h.title}</b><span>{h.className} · {h.teacherName} · 截止 {formatDate(h.deadline) || '不限'}</span></div>
              <div className="row">
                {Number(h.pendingCount) > 0 ? <span className="badge orange">待批改 {h.pendingCount}</span> : null}
                {Number(h.myStatus) === 1 ? <span className="badge green">已批改{h.myScore != null ? ` ${h.myScore}分` : ''}</span> : null}
                {Number(h.myStatus) === 0 ? <span className="badge blue">已提交</span> : null}
                {Number(h.status) === 2 ? <span className="badge gray">已结束</span> : null}
                {realStudent && h.myStatus == null && Number(h.status) === 1 ? <span className="badge blue">待提交</span> : null}
              </div>
            </div>
          </Link>
        ))}
        {!filtered.length ? <div className="empty">暂无作业</div> : null}
      </div>
    </div>
  );
}
