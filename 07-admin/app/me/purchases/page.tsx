'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate } from '@/lib/client/api';

export default function PurchasesPage() {
  const { user, loading } = useAuth();
  const [list, setList] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (loading || !user) return;
    backendApi<any[]>('/entitlements').then(setList).catch(e => setMsg(e.message));
  }, [loading, user]);

  return (
    <div>
      <div className="page-head"><div><h1>我的已购</h1><p>VIP / 系列课 / 单视频权益</p></div></div>
      {msg ? <div className="card error-text">{msg}</div> : null}
      <div className="list">
        {list.map((e: any) => (
          <div key={e.id} className="list-item row-between">
            <div className="list-main"><b>{e.title || e.typeText}</b><span>{e.typeText} · 开始 {formatDate(e.startAt)} · 到期 {e.expireAt ? formatDate(e.expireAt) : '长期有效'}</span></div>
            <span className="badge green">有效</span>
          </div>
        ))}
        {!list.length ? <div className="empty">暂无已购权益</div> : null}
      </div>
    </div>
  );
}
