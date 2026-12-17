'use client';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate, gradeName } from '@/lib/client/api';

const ROLE_TEXT: Record<number, string> = { 1: '学生', 2: '老师', 9: '管理员' };

export default function AdminUsersPage() {
  const { user, viewRole, loading } = useAuth();
  const [data, setData] = useState<any>({ list: [], total: 0, stats: {} });
  const [keyword, setKeyword] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [auditStatus, setAuditStatus] = useState('');
  const [grade, setGrade] = useState('');
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('page', String(page)); params.set('pageSize', '20');
    if (keyword.trim()) params.set('keyword', keyword.trim());
    if (role) params.set('role', role);
    if (status !== '') params.set('status', status);
    if (auditStatus !== '') params.set('auditStatus', auditStatus);
    if (grade) params.set('grade', grade);
    try {
      const res = await backendApi<any>(`/admin/users?${params.toString()}`);
      setData(res);
    } catch (e: any) { setMsg(e.message); }
  }, [page, keyword, role, status, auditStatus, grade]);

  useEffect(() => { if (!loading && user && viewRole === 'admin') void load(); }, [load, loading, user, viewRole]);

  if (user && viewRole !== 'admin') return <div className="card">用户管理仅管理员模式可用，请切换到管理员模式。</div>;

  async function toggleStatus(u: any) {
    if (Number(u.role) === 9) { setMsg('不能禁用管理员'); return; }
    const next = Number(u.status) === 1 ? 0 : 1;
    if (!window.confirm(`确定${next === 0 ? '禁用' : '启用'}用户「${u.nickname || u.username}」吗？`)) return;
    setBusy(true); setMsg('');
    try {
      await backendApi(`/admin/users/${u.id}/status`, { method: 'PUT', body: { status: next } });
      setMsg(next === 0 ? '已禁用' : '已启用');
      await load();
    } catch (e: any) { setMsg(e.message || '操作失败'); }
    finally { setBusy(false); }
  }

  const stats = data.stats || {};
  const totalPages = Math.max(1, Math.ceil((data.total || 0) / 20));

  function search() { setPage(1); void load(); }

  return (
    <div>
      <div className="page-head"><div><h1>用户管理</h1><p>查看平台学生 / 老师 / 管理员账号，支持搜索筛选与启用禁用</p></div></div>
      <div className="grid grid-6 users-stats">
        <div className="stat-card"><div className="stat-num">{stats.userCount ?? 0}</div><div className="stat-label">用户总数</div></div>
        <div className="stat-card"><div className="stat-num">{stats.studentCount ?? 0}</div><div className="stat-label">学生</div></div>
        <div className="stat-card"><div className="stat-num">{stats.teacherCount ?? 0}</div><div className="stat-label">已通过老师</div></div>
        <div className="stat-card"><div className="stat-num">{stats.pendingTeacherCount ?? 0}</div><div className="stat-label">待审核老师</div></div>
        <div className="stat-card"><div className="stat-num">{stats.adminCount ?? 0}</div><div className="stat-label">管理员</div></div>
        <div className="stat-card"><div className="stat-num">{stats.disabledCount ?? 0}</div><div className="stat-label">已禁用</div></div>
      </div>
      {msg ? <div className="card small" style={{ marginTop: 12 }}>{msg}</div> : null}
      <div className="card mt-16">
        <div className="table-filter">
          <input className="input filter-keyword" value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="用户名 / 手机号 / 昵称" onKeyDown={e => { if (e.key === 'Enter') search(); }} />
          <select className="input filter-select" value={role} onChange={e => { setRole(e.target.value); setPage(1); }}>
            <option value="">全部角色</option><option value="1">学生</option><option value="2">老师</option><option value="9">管理员</option>
          </select>
          <select className="input filter-select" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
            <option value="">全部状态</option><option value="1">正常</option><option value="0">已禁用</option>
          </select>
          <select className="input filter-select" value={auditStatus} onChange={e => { setAuditStatus(e.target.value); setPage(1); }}>
            <option value="">审核状态</option><option value="1">待审核</option><option value="2">已通过</option><option value="3">已驳回</option><option value="0">无需审核</option>
          </select>
          <select className="input filter-select" value={grade} onChange={e => { setGrade(e.target.value); setPage(1); }}>
            <option value="">全部年级</option>{Array.from({ length: 12 }, (_, i) => i + 1).map(g => <option key={g} value={g}>{gradeName(g)}</option>)}
          </select>
          <button type="button" className="btn" onClick={search}>搜索</button>
        </div>
        <div style={{ overflowX: 'auto', marginTop: 14 }}>
          <table className="table table-users">
            <thead>
              <tr><th>ID</th><th>用户名</th><th>昵称</th><th>手机号</th><th>角色</th><th>年级/学科</th><th>状态</th><th>审核</th><th>最后登录</th><th>操作</th></tr>
            </thead>
            <tbody>
              {(data.list || []).map((u: any) => {
                const roleNum = Number(u.role);
                const roleCls = roleNum === 9 ? 'purple' : roleNum === 2 ? 'blue' : 'gray';
                return (
                <tr key={u.id}>
                  <td>{u.id}</td>
                  <td>{u.username}</td>
                  <td>{u.nickname || '-'}</td>
                  <td>{u.phone || '-'}</td>
                  <td><span className={`badge ${roleCls}`}>{ROLE_TEXT[roleNum] || u.role}</span></td>
                  <td>{roleNum === 1 ? gradeName(u.grade) : roleNum === 2 ? `${u.subjectName || ''} ${(u.teacherGrades || []).map(gradeName).join('、')}`.trim() : '-'}</td>
                  <td>{Number(u.status) === 1 ? <span className="badge green">正常</span> : <span className="badge red">已禁用</span>}</td>
                  <td>{roleNum === 2 ? (u.auditStatus === 2 ? <span className="badge green">已通过</span> : u.auditStatus === 3 ? <span className="badge red">已驳回</span> : <span className="badge orange">待审核</span>) : <span className="muted">-</span>}</td>
                  <td>{formatDate(u.lastLoginAt) || '-'}</td>
                  <td>
                    <div className="row">
                      <button type="button" className="btn btn-light btn-sm" onClick={() => setDetail(u)}>详情</button>
                      {roleNum !== 9 ? (
                        <button type="button" className={`btn btn-sm ${Number(u.status) === 1 ? 'btn-danger' : ''}`} disabled={busy} onClick={() => toggleStatus(u)}>{Number(u.status) === 1 ? '禁用' : '启用'}</button>
                      ) : null}
                    </div>
                  </td>
                </tr>
                );
              })}
              {!(data.list || []).length ? <tr><td colSpan={10} className="empty">暂无用户</td></tr> : null}
            </tbody>
          </table>
        </div>
        <div className="row-between mt-12">
          <span className="small muted">共 {data.total || 0} 条 · 第 {page}/{totalPages} 页</span>
          <div className="row">
            <button type="button" className="btn btn-light btn-sm" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</button>
            <button type="button" className="btn btn-light btn-sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>下一页</button>
          </div>
        </div>
      </div>
      {detail ? (
        <div className="mask" onClick={() => setDetail(null)}>
          <div className="dialog" onClick={e => e.stopPropagation()}>
            <div className="row-between"><h2>用户详情 #{detail.id}</h2><button type="button" className="btn btn-light btn-sm" onClick={() => setDetail(null)}>关闭</button></div>
            <table className="table">
              <tbody>
                {[
                  ['用户名', detail.username], ['昵称', detail.nickname || '-'], ['角色', ROLE_TEXT[Number(detail.role)]], ['状态', Number(detail.status) === 1 ? '正常' : '已禁用'],
                  ['手机号', detail.phone ? `${detail.phone}（${detail.phoneVerified ? '已微信验证' : '手动绑定'}）` : '未绑定'],
                  ['年级', detail.grade ? gradeName(detail.grade) : '-'], ['学科', detail.subjectName || '-'],
                  ['任教年级', (detail.teacherGrades || []).map(gradeName).join('、') || '-'],
                  ['老师审核', Number(detail.role) === 2 ? (detail.auditStatus === 2 ? '已通过' : detail.auditStatus === 3 ? '已驳回' : '待审核') : '-'],
                  ['审核备注', detail.auditRemark || '-'],
                  ['openid（脱敏）', detail.openidMasked || '-'],
                  ['VIP 到期', formatDate(detail.vipExpireAt) || '-'],
                  ['最后登录', formatDate(detail.lastLoginAt) || '-'],
                  ['注册时间', formatDate(detail.createdAt) || '-'],
                ].map(([k, v]) => <tr key={String(k)}><th style={{ width: 130 }}>{k}</th><td>{String(v ?? '-')}</td></tr>)}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
