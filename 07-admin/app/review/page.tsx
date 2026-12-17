'use client';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate, gradeName } from '@/lib/client/api';

export default function AdminReviewPage() {
  const { user, viewRole, loading } = useAuth();
  const [list, setList] = useState<any[]>([]);
  const [filter, setFilter] = useState('1');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const qs = filter ? `&status=${filter}` : '';
      const res = await backendApi<any>(`/admin/teachers?page=1&pageSize=100${qs}`);
      setList(res.list || []);
    } catch (e: any) { setMsg(e.message); }
  }, [filter]);

  useEffect(() => { if (!loading && user && viewRole === 'admin') void load(); }, [load, loading, user, viewRole]);

  if (user && viewRole !== 'admin') return <div className="card">老师审核仅管理员模式可用，请切换到管理员模式。</div>;

  async function audit(id: number, status: 2 | 3) {
    let remark = '';
    if (status === 3) {
      remark = window.prompt('请输入驳回原因', '') || '';
      if (!remark.trim()) return;
    }
    setBusy(true); setMsg('');
    try {
      await backendApi(`/admin/teachers/${id}/audit`, { method: 'POST', body: { status, remark } });
      setMsg(status === 2 ? '已通过' : '已驳回');
      await load();
    } catch (e: any) { setMsg(e.message || '操作失败'); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <div className="page-head"><div><h1>老师审核</h1><p>审核老师入驻申请，通过后老师可上传视频、建班与布置作业</p></div></div>
      {msg ? <div className="card small">{msg}</div> : null}
      <div className="tabs">
        {[['1', '待审核'], ['2', '已通过'], ['3', '已驳回'], ['', '全部']].map(([k, n]) => (
          <button key={k} type="button" className={`tab${filter === k ? ' active' : ''}`} onClick={() => setFilter(k)}>{n}</button>
        ))}
      </div>
      <div className="review-grid">
        {list.map((t: any) => {
          const st = Number(t.auditStatus);
          const badgeCls = st === 2 ? 'green' : st === 3 ? 'red' : 'orange';
          const badgeText = st === 2 ? '已通过' : st === 3 ? '已驳回' : '待审核';
          const name = t.nickname || '老师';
          return (
            <div key={t.id} className="review-card">
              <div className="review-head">
                <div className="review-person">
                  <span className="review-avatar" aria-hidden="true">{name.trim().slice(0, 1)}</span>
                  <div className="review-name">
                    <b>{name}{t.realName ? `（${t.realName}）` : ''}</b>
                    <span>ID {t.id} · 用户名 {t.username}</span>
                  </div>
                </div>
                <span className={`badge ${badgeCls}`}>{badgeText}</span>
              </div>
              <div className="review-meta">
                <div><b>学科：</b>{t.subjectName || '未填写'}</div>
                <div><b>注册时间：</b>{formatDate(t.createdAt) || '-'}</div>
                <div className="span-2"><b>任教年级：</b>{(t.teacherGrades || []).map(gradeName).join('、') || '未填写'}</div>
                {t.auditRemark ? <div className="span-2"><b>备注：</b>{t.auditRemark}</div> : null}
              </div>
              {st === 1 ? (
                <div className="review-actions">
                  <span className="review-note">通过后可上传视频、建班与布置作业</span>
                  <button type="button" className="btn btn-sm" disabled={busy} onClick={() => audit(t.id, 2)}>通过</button>
                  <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => audit(t.id, 3)}>驳回</button>
                </div>
              ) : null}
            </div>
          );
        })}
        {!list.length ? <div className="card empty" style={{ gridColumn: '1 / -1' }}>暂无数据</div> : null}
      </div>
    </div>
  );
}
