'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, gradeName } from '@/lib/client/api';

export default function MePage() {
  const { user, viewRole, loading } = useAuth();
  const [account, setAccount] = useState<any>(null);
  const [stats, setStats] = useState<any>({});

  useEffect(() => {
    if (loading || !user) return;
    Promise.all([
      backendApi<any>('/time/account').catch(() => null),
      backendApi<any>('/learning/history?page=1&pageSize=1').catch(() => null),
      viewRole === 'teacher' ? backendApi<any>('/teacher/stats').catch(() => null) : Promise.resolve(null),
      viewRole === 'admin' ? backendApi<any>('/admin/stats').catch(() => null) : Promise.resolve(null),
      viewRole === 'student' ? backendApi<any>('/classes').catch(() => []) : Promise.resolve(null),
    ]).then(([acc, hist, ts, as, classes]) => {
      setAccount(acc); setStats({ historyTotal: hist?.total || 0, teacher: ts, admin: as, classCount: Array.isArray(classes) ? classes.length : 0 });
    });
  }, [user, viewRole, loading]);

  if (loading || !user) return <div>加载中…</div>;

  return (
    <div>
      <div className="card">
        <div className="row wrap">
          <div style={{ width: 58, height: 58, borderRadius: 16, background: 'linear-gradient(135deg,#0d9488,#0f766e)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 24, fontWeight: 800, boxShadow: '0 8px 18px rgba(13,148,136,.22)' }}>{(user.nickname || user.username || '学').slice(0, 1)}</div>
          <div>
            <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>{user.nickname || user.username}</h1>
            <div className="row wrap">
              <span className="badge blue">{user.roleName}</span>
              {user.grade ? <span className="badge gray">{gradeName(user.grade)}</span> : null}
              <span className="badge green">{viewRole === 'student' ? '学习模式' : viewRole === 'teacher' ? '老师模式' : '管理员模式'}</span>
            </div>
          </div>
          <div style={{ flex: 1 }} />
          <Link className="btn btn-light btn-sm" href={`/me/account`}>账号资料</Link>
        </div>
        <div className="grid grid-3 mt-16">
          <div className="stat-card"><div className="stat-num">{account ? Math.floor((account.balanceSeconds || 0) / 60) : 0} 分钟</div><div className="stat-label">阅读时长余额</div></div>
          <div className="stat-card"><div className="stat-num">{stats.historyTotal || 0}</div><div className="stat-label">学习记录</div></div>
          {viewRole === 'student' ? <div className="stat-card"><div className="stat-num">{stats.classCount || 0}</div><div className="stat-label">我的班级</div></div> : null}
          {viewRole === 'teacher' && stats.teacher ? <div className="stat-card"><div className="stat-num">{stats.teacher.pendingGrade || 0}</div><div className="stat-label">待批改</div></div> : null}
          {viewRole === 'admin' && stats.admin ? <div className="stat-card"><div className="stat-num">{stats.admin.pendingTeacher || 0}</div><div className="stat-label">待审核老师</div></div> : null}
        </div>
      </div>
      <div className="card">
        <div className="card-title">功能入口</div>
        <div className="grid grid-3">
          {[
            ['学习计划', '/me/plan', viewRole !== 'admin'],
            ['阅读时长', '/me/time', true],
            ['学习记录', '/me/history', true],
            ['VIP 权益', '/vip', viewRole === 'student'],
            ['我的已购', '/me/purchases', viewRole === 'student'],
            ['登录验证码', '/me/login-code', true],
            ['账号资料', '/me/account', true],
            ['关于', '/me/about', true],
          ].filter(([, , show]) => show).map(([label, path]) => (
            <Link key={String(path)} className="card" style={{ padding: 14 }} href={`${path}`}><b>{label}</b><div className="small muted">点击进入</div></Link>
          ))}
        </div>
      </div>
    </div>
  );
}
