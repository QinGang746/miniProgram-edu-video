'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate, formatSeconds } from '@/lib/client/api';

export default function HistoryPage() {
  const { user, loading } = useAuth();
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (loading || !user) return;
    backendApi<any>('/learning/history?page=1&pageSize=100').then(d => { setList(d.list || []); setTotal(d.total || 0); }).catch(e => setMsg(e.message));
  }, [loading, user]);

  return (
    <div>
      <div className="page-head"><div><h1>学习记录</h1><p>共 {total} 条观看记录</p></div></div>
      {msg ? <div className="card error-text">{msg}</div> : null}
      <div className="list">
        {list.map((h: any) => (
          <Link key={h.id} className="list-item" href={`/videos/${h.videoId}`}>
            <div className="row-between wrap">
              <div className="list-main"><b>{h.title}</b><span>{h.courseTitle || ''} · {h.teacherName || ''} · 已看 {h.percent || 0}% · {formatSeconds(h.progress)} / {formatSeconds(h.duration)}</span></div>
              <span className="badge gray">{h.finished ? '已完成' : '学习中'}</span>
            </div>
          </Link>
        ))}
        {!list.length ? <div className="empty">暂无学习记录</div> : null}
      </div>
    </div>
  );
}
