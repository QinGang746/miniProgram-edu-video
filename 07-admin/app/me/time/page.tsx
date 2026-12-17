'use client';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate, formatSeconds } from '@/lib/client/api';

export default function TimePage() {
  const { user, loading } = useAuth();
  const [account, setAccount] = useState<any>({ balanceSeconds: 0 });
  const [tasks, setTasks] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    try {
      const [acc, t, lg] = await Promise.all([
        backendApi<any>('/time/account'), backendApi<any[]>('/time/tasks'), backendApi<any>('/time/ledger?page=1&pageSize=20'),
      ]);
      setAccount(acc); setTasks(t); setLedger(lg.list || []);
    } catch (e: any) { setMsg(e.message); }
  }, []);
  useEffect(() => { if (!loading && user) void load(); }, [load, loading, user]);

  async function claim(id: number) {
    setMsg('');
    try {
      const res = await backendApi<any>(`/time/tasks/${id}/claim`, { method: 'POST', body: {} });
      setMsg(`领取成功，+${Math.round(res.rewardSeconds / 60)} 分钟`);
      await load();
    } catch (e: any) { setMsg(e.message || '领取失败'); }
  }

  return (
    <div>
      <div className="page-head"><div><h1>阅读时长</h1><p>观看 VIP 视频可消耗阅读时长，VIP 会员免时长</p></div></div>
      {msg ? <div className="card small">{msg}</div> : null}
      <div className="card">
        <div className="small muted">当前余额</div>
        <div style={{ fontSize: 30, fontWeight: 800, color: '#0d9488' }}>{formatSeconds(account.balanceSeconds)}</div>
        <div className="small muted">累计获得 {formatSeconds(account.totalEarned)} · 累计消耗 {formatSeconds(account.totalConsumed)}</div>
      </div>
      <div className="card">
        <div className="card-title">时长任务</div>
        <div className="grid grid-3">
          {tasks.map((t: any) => (
            <div key={t.id} className="card" style={{ boxShadow: 'none', background: 'var(--a-surface-soft)' }}>
              <div className="row-between"><b>{t.title}</b><span className="badge orange">+{Math.round(t.rewardSeconds / 60)} 分钟</span></div>
              <div className="small muted mt-8">{t.description}</div>
              <div className="small muted mt-8">今日已完成 {t.doneToday}/{t.dailyLimit}</div>
              <button type="button" className="btn btn-sm mt-12" disabled={Number(t.left) <= 0} onClick={() => claim(t.id)}>{Number(t.left) > 0 ? '领取' : '今日已完成'}</button>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="card-title">时长流水</div>
        <div className="list">
          {ledger.map((l: any) => (
            <div key={l.id} className="list-item row-between">
              <div className="list-main"><b>{l.source || l.title || '观看视频'}</b><span>{formatDate(l.createdAt)}</span></div>
              <span className={`badge ${Number(l.direction) === 1 ? 'green' : 'orange'}`}>{Number(l.direction) === 1 ? '+' : '-'}{Math.round((l.seconds || 0) / 60)} 分钟</span>
            </div>
          ))}
          {!ledger.length ? <div className="empty">暂无流水</div> : null}
        </div>
      </div>
    </div>
  );
}
