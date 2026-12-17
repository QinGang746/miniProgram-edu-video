'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, gradeName } from '@/lib/client/api';

export default function ClassesPage() {
  const { user, viewRole, loading } = useAuth();
  const [list, setList] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (loading || !user) return;
    backendApi<any[]>('/classes').then(rows => {
      let filtered = rows || [];
      const realIsStudent = Number(user.role) === 1 && viewRole === 'student';
      if (!realIsStudent) {
        if (viewRole === 'admin') filtered = rows;
        else filtered = rows.filter((c: any) => Number(c.teacherId) === Number(user.id));
      }
      setList(filtered);
    }).catch(e => setMsg(e.message));
  }, [user, loading, viewRole]);

  if (loading || !user) return <div>加载中…</div>;
  const realStudent = Number(user.role) === 1 && viewRole === 'student';
  const canCreate = viewRole === 'teacher' && (user.role === 2 || user.role === 9);
  const isAdmin = viewRole === 'admin';

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>{isAdmin ? '全部班级' : viewRole === 'teacher' ? '我创建的班级' : '我的班级'}</h1>
          <p>{isAdmin ? '平台全部班级' : viewRole === 'teacher' ? '管理你的班级' : '加入班级并查看班级作业'} · 共 {list.length} 个</p>
        </div>
        <div className="row">
          {realStudent ? <Link className="btn" href={`/classes/join`}>加入班级</Link> : null}
          {canCreate ? <Link className="btn" href={`/classes/create`}>创建班级</Link> : null}
        </div>
      </div>
      {msg ? <div className="card error-text">{msg}</div> : null}
      <div className="grid grid-2">
        {list.map((c: any) => (
          <Link key={c.id} className="card" href={`/classes/${c.id}`}>
            <div className="row-between">
              <h2 className="card-title" style={{ margin: 0, fontSize: 16 }}>{c.name}</h2>
              <span className={`badge ${Number(c.status) === 1 ? 'green' : 'gray'}`}>{Number(c.status) === 1 ? '进行中' : '已归档'}</span>
            </div>
            <div className="small muted mt-8">{c.teacherName} · {c.subjectName || gradeName(c.grade)} · {gradeName(c.grade)}</div>
            <div className="small muted mt-8">{c.memberCount || 0} 名成员 · {c.homeworkCount || 0} 份作业</div>
            {c.inviteCode ? <div className="small mt-8">邀请码：<b>{c.inviteCode}</b></div> : null}
            {c.notice ? <div className="small muted mt-8" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.notice}</div> : null}
          </Link>
        ))}
      </div>
      {!list.length ? <div className="card empty">{realStudent ? '还没有加入班级' : viewRole === 'teacher' ? '还没有创建班级' : '暂无班级'}</div> : null}
    </div>
  );
}
