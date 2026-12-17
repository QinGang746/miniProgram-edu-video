'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate } from '@/lib/client/api';

export default function TeacherVideosPage() {
  const { user, viewRole, loading } = useAuth();
  const [list, setList] = useState<any[]>([]);
  const [filter, setFilter] = useState('all');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    if (!user) return;
    backendApi<any[]>('/teacher/videos').then(setList).catch(e => setMsg(e.message));
  }, [user]);
  useEffect(() => { if (!loading && user) load(); }, [load, loading, user]);

  if (user && viewRole !== 'teacher') return <div className="card">请切换到老师模式查看我的视频。</div>;

  const filtered = list.filter((v: any) => filter === 'all' ? true : filter === 'online' ? Number(v.status) === 1 : filter === 'draft' ? Number(v.status) === 0 : Number(v.status) === 2);
  const online = list.filter(v => Number(v.status) === 1).length;
  const draft = list.filter(v => Number(v.status) === 0).length;

  async function toggle(v: any) {
    const next = Number(v.status) === 1 ? 2 : 1;
    try {
      await backendApi(`/videos/${v.id}`, { method: 'PUT', body: { status: next } });
      setMsg(next === 1 ? '已上架' : '已下架');
      load();
    } catch (e: any) { setMsg(e.message || '操作失败'); }
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>我的视频</h1><p>共 {list.length} 个 · 已上架 {online} · 草稿/下架 {list.length - online}</p></div>
        <Link className="btn" href={`/teacher/upload`}>上传视频</Link>
      </div>
      {msg ? <div className="card small">{msg}</div> : null}
      <div className="tabs">
        {[['all', '全部'], ['online', '已上架'], ['draft', '草稿'], ['offline', '已下架']].map(([k, n]) => (
          <button key={k} type="button" className={`tab${filter === k ? ' active' : ''}`} onClick={() => setFilter(k)}>{n}</button>
        ))}
      </div>
      <div className="list">
        {filtered.map((v: any) => (
          <div key={v.id} className="list-item row-between wrap">
            <div className="list-main">
              <b>{v.title}</b>
              <span>{v.courseTitle || ''} · {v.gradeName || ''} · {v.accessText || ''} · {v.views || 0} 次播放 · {formatDate(v.createdAt)}</span>
              <span>
                <span className={`badge ${Number(v.status) === 1 ? 'green' : Number(v.status) === 0 ? 'gray' : 'orange'}`}>{Number(v.status) === 1 ? '已上架' : Number(v.status) === 0 ? '草稿' : '已下架'}</span>
              </span>
            </div>
            <div className="row">
              <button type="button" className="btn btn-sm" onClick={() => toggle(v)}>{Number(v.status) === 1 ? '下架' : '上架'}</button>
            </div>
          </div>
        ))}
        {!filtered.length ? <div className="empty">暂无视频，去上传一个吧</div> : null}
      </div>
    </div>
  );
}
