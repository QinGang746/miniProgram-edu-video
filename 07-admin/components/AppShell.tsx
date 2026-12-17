'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AuthProvider, useAuth } from './AuthProvider';

const PLAIN = new Set(['/login', '/403']);

const ICON_PATHS: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5V21H5a2 2 0 0 1-2-2z M9 21v-7h6v7',
  courses: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z M4 5.5v15 M8 7.5h8 M8 11.5h6',
  homework: 'M8 4h8a1 1 0 0 1 1 1v1h2v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6h2V5a1 1 0 0 1 1-1z M9 3h6v3H9z M8.5 11h7 M8.5 14.5h4.5',
  classes: 'M16.5 21v-2a3.5 3.5 0 0 0-3.5-3.5H7A3.5 3.5 0 0 0 3.5 19v2 M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20.5 21v-2a3.5 3.5 0 0 0-2.6-3.38 M15.5 4.2a4 4 0 0 1 0 7.6',
  me: 'M20 21a8 8 0 0 0-16 0 M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10',
  plan: 'M7 3v3 M17 3v3 M4 8h16 M5 5h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M8 12h2 M14 12h2 M8 16h2 M14 16h2',
  time: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18 M12 7v5l3.2 1.8',
  history: 'M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5 M3.5 4v4.5H8 M12 7.5V12l3 1.8',
  vip: 'M3 8.5l4.5 3L12 4l4.5 7.5L21 8.5l-1.8 9.5H4.8z M7 21h10',
  purchases: 'M4 4h16v16H4z M4 9h16 M9 4v16 M13 13h3',
  loginCode: 'M14.5 9.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0z M13 11l7 7 M17 15l2-2 M19 17l2-2',
  account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M5 20a7 7 0 0 1 14 0 M6 3h12v18H6z',
  about: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18 M12 11v5 M12 8h.01',
  upload: 'M12 16V4 M7.5 8.5 12 4l4.5 4.5 M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3',
  videos: 'M4 5h16v14H4z M10 9.5l5 2.5-5 2.5z',
  homeworkEdit: 'M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z',
  review: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M16 11l2 2 4-4',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
};

function MenuIcon({ name }: { name: string }) {
  const d = ICON_PATHS[name] || ICON_PATHS.about;
  return (
    <svg className="menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function MobileMenuIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16 M4 12h16 M4 17h16" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 17l5-5-5-5 M15 12H3 M15 3h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4" />
    </svg>
  );
}

function ShellLayout({ children }: { children: React.ReactNode }) {
  const { user, mode, modes, viewRole, menus, setMode, logout, loading, allowed } = useAuth();
  const pathname = usePathname();
  const active = (pathname || '/').replace(/^\/admin(?=\/|$)/, '') || '/';
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => { setNavOpen(false); }, [pathname]);
  useEffect(() => {
    try { setCollapsed(localStorage.getItem('edu_admin_sidebar_collapsed') === '1'); } catch { /* ignore */ }
  }, []);
  const toggleCollapsed = () => {
    setCollapsed(prev => {
      const next = !prev;
      try { localStorage.setItem('edu_admin_sidebar_collapsed', next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setNavOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOpen]);

  if (loading || !user || !allowed) {
    return (
      <div className="center-page">
        <span className="loading-dot" aria-hidden="true" />
        {loading || !user ? '正在校验登录状态…' : '正在返回首页…'}
      </div>
    );
  }

  const displayName = user.nickname || user.username;
  const avatarText = (displayName || '微').trim().slice(0, 1);
  const viewLabel = viewRole === 'student' ? '学生' : viewRole === 'teacher' ? '老师' : '管理员';
  const activeModeName = modes.find(m => m.key === mode)?.name || mode;

  return (
    <div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
      <button
        type="button"
        className={`sidebar-overlay${navOpen ? ' show' : ''}`}
        aria-label="关闭导航菜单"
        tabIndex={navOpen ? 0 : -1}
        onClick={() => setNavOpen(false)}
      />
      <aside id="admin-sidebar" className={`sidebar${navOpen ? ' open' : ''}`} aria-label="主导航">
        <div className="brand">
          <span className="brand-logo" aria-hidden="true">微</span>
          <div>
            <b>微课学堂</b>
            <span className="brand-sub">教学与运营后台</span>
          </div>
        </div>

        <div className="side-profile">
          <span className="side-avatar" aria-hidden="true">{avatarText}</span>
          <div className="side-profile-text">
            <div className="side-name">{displayName}</div>
            <div className="side-meta">{user.roleName} · @{user.username}</div>
          </div>
          <span className={`mode-tag ${viewRole}`}>{activeModeName}</span>
        </div>

        <nav className="side-menu">
          {menus.map(group => (
            <div key={group.group} className="menu-group">
              <div className="menu-title">{group.title}</div>
              {group.items.map(item => {
                const itemActive = item.path === '/' ? active === '/' : active === item.path || active.startsWith(item.path + '/');
                return (
                  <Link
                    key={item.key}
                    href={item.path}
                    title={collapsed ? item.title : undefined}
                    className={`menu-item${itemActive ? ' active' : ''}`}
                    aria-current={itemActive ? 'page' : undefined}
                  >
                    <MenuIcon name={item.key} />
                    <span>{item.title}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <span className="sidebar-foot-dot" aria-hidden="true" />
          微课学堂 · 后台管理系统
        </div>
      </aside>

      <button
        type="button"
        className="sidebar-toggle"
        onClick={toggleCollapsed}
        aria-label={collapsed ? '展开导航菜单' : '折叠导航菜单'}
        aria-expanded={!collapsed}
        aria-controls="admin-sidebar"
        title={collapsed ? '展开导航菜单' : '折叠导航菜单'}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={collapsed ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} />
        </svg>
      </button>

      <div className="main-wrap">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="打开导航菜单"
              aria-expanded={navOpen}
              aria-controls="admin-sidebar"
              onClick={() => setNavOpen(v => !v)}
            >
              <MobileMenuIcon />
            </button>
            <span className="view-badge">当前视角：{viewLabel}</span>
            {modes.length > 1 ? (
              <div className="mode-switch" role="group" aria-label="切换视角模式">
                {modes.map(m => (
                  <button
                    key={m.key}
                    type="button"
                    className={mode === m.key ? 'active' : ''}
                    onClick={() => setMode(m.key)}
                    title={m.desc}
                    aria-pressed={mode === m.key}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="topbar-right">
            <span className="user-chip">
              <span className="user-avatar" aria-hidden="true">{avatarText}</span>
              <span className="user-chip-text">
                {displayName}
                <small>{user.roleName}</small>
              </span>
            </span>
            <button type="button" className="topbar-logout" onClick={logout} title="退出登录">
              <LogoutIcon />
              <span>退出登录</span>
            </button>
          </div>
        </header>
        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}

function ShellRoot({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const clean = (pathname || '/').replace(/^\/admin(?=\/|$)/, '') || '/';
  if (PLAIN.has(clean)) return <>{children}</>;
  return (
    <AuthProvider>
      <ShellLayout>{children}</ShellLayout>
    </AuthProvider>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  return <ShellRoot>{children}</ShellRoot>;
}
