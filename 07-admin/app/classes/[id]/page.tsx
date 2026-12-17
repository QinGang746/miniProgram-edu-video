'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate, gradeName } from '@/lib/client/api';

export default function ClassDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);
  const { user, viewRole, loading } = useAuth();
  const router = useRouter();
  const [cls, setCls] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [homework, setHomework] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id || !user) return;
    try {
      const [c, m, h] = await Promise.all([
        backendApi<any>(`/classes/${id}`),
        backendApi<any>(`/classes/${id}/members?page=1&pageSize=100`),
        backendApi<any>(`/homework?page=1&pageSize=50&classId=${id}`),
      ]);
      setCls(c); setMembers(m.list || []); setHomework(h.list || []);
    } catch (e: any) { setMsg(e.message); }
  }, [id, user]);

  useEffect(() => { if (!loading && user) void load(); }, [load, loading, user]);

  const canManage = !!cls && viewRole === 'teacher' && (user?.role === 9 || user?.auditStatus === 2) && Number(cls.teacherId) === Number(user?.id);

  async function removeMember(uid: number, name: string) {
    if (!window.confirm(`确定将「${name}」移出班级吗？`)) return;
    setBusy(true); setMsg('');
    try { await backendApi(`/classes/${id}/members/${uid}`, { method: 'DELETE' }); await load(); }
    catch (e: any) { setMsg(e.message); }
    finally { setBusy(false); }
  }

  async function archiveClass() {
    if (!window.confirm('归档后班级不再接受新成员，历史数据保留，确定归档吗？')) return;
    setBusy(true); setMsg('');
    try { await backendApi(`/classes/${id}`, { method: 'DELETE' }); router.push('/classes'); }
    catch (e: any) { setMsg(e.message); setBusy(false); }
  }

  if (msg && !cls) return <div className="card error-text">{msg}</div>;
  if (!cls) return <div className="empty">加载中…</div>;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>{cls.name}</h1>
          <p>{gradeName(cls.grade)} · {cls.teacherName} · {cls.memberCount || 0} 位成员 · {cls.homeworkCount || 0} 份作业</p>
        </div>
        <div className="row">
          <Link className="btn btn-light btn-sm" href={`/classes`}>返回班级列表</Link>
          {canManage ? <Link className="btn btn-sm" href={`/teacher/homework/edit?classId=${cls.id}`}>布置作业</Link> : null}
        </div>
      </div>
      {msg ? <div className="card error-text">{msg}</div> : null}
      <div className="card">
        {cls.notice ? <div className="pre">公告：{cls.notice}</div> : null}
        {cls.intro ? <div className="pre muted mt-8">{cls.intro}</div> : null}
        <div className="row wrap mt-12">
          {canManage && cls.inviteCode ? <span className="badge blue">邀请码：{cls.inviteCode}</span> : null}
          <span className="badge gray">{Number(cls.status) === 1 ? '进行中' : '已归档'}</span>
          {Number(user?.role) === 1 && viewRole === 'student' ? <span className="badge green">已加入</span> : null}
        </div>
        {canManage ? <div className="row mt-12"><button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={archiveClass}>归档班级</button></div> : null}
      </div>
      <div className="grid grid-2 mt-16">
        <div className="card">
          <div className="card-title">班级作业（{homework.length}）</div>
          <div className="list">
            {homework.map((h: any) => (
              <Link key={h.id} className="list-item" href={`/homework/${h.id}`}>
                <div className="list-main"><b>{h.title}</b><span>截止 {formatDate(h.deadline) || '不限'}</span></div>
              </Link>
            ))}
            {!homework.length ? <div className="empty">本班还没有作业</div> : null}
          </div>
        </div>
        <div className="card">
          <div className="card-title">班级成员（{members.length}）</div>
          <div className="list">
            {members.map((m: any) => (
              <div key={m.id} className="list-item row-between">
                <div className="list-main"><b>{m.nickname || '用户'}</b><span>{gradeName(m.grade)} · {formatDate(m.joinedAt)} 加入</span></div>
                {canManage ? <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => removeMember(m.id, m.nickname)}>移除</button> : null}
              </div>
            ))}
            {!members.length ? <div className="empty">暂无成员</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
