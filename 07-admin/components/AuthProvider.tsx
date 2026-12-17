'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { authApi } from '@/lib/client/api';
import { modeOptions, normalizeMode, viewRoleOf, type AuthUser, type ModeKey, type ModeOption, type ViewRole } from '@/lib/auth/modes';
import { canAccessPath, getMenuGroups, type MenuGroup } from '@/lib/auth/menus';

type AuthValue = {
  user: AuthUser | null;
  loading: boolean;
  allowed: boolean;
  mode: ModeKey;
  modes: ModeOption[];
  viewRole: ViewRole;
  menus: MenuGroup[];
  setMode: (mode: string) => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthValue>({
  user: null, loading: true, allowed: true, mode: 'study', modes: [], viewRole: 'student', menus: [],
  setMode: () => {}, refresh: async () => {}, logout: async () => {},
});

export const useAuth = () => useContext(Ctx);

const MODE_KEY = 'edu_admin_view_mode';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const cleanPath = (pathname || '/').replace(/^\/admin(?=\/|$)/, '') || '/';
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [modeKey, setModeKey] = useState<ModeKey | ''>('');
  // 用 ref 保存当前路径，避免 load 依赖路径变化而在每次切换菜单时重复请求 /me
  const cleanPathRef = useRef(cleanPath);
  cleanPathRef.current = cleanPath;

  const load = useCallback(async () => {
    try {
      const data = await authApi<{ user: AuthUser }>('/me');
      setUser(data.user);
      setModeKey(prev => prev || normalizeMode(data.user.role, typeof window !== 'undefined' ? localStorage.getItem(MODE_KEY) : ''));
    } catch (e: any) {
      setUser(null);
      const path = cleanPathRef.current;
      if (path !== '/login' && path !== '/403') router.replace('/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const id = setInterval(() => { void load(); }, 60_000);
    const onVis = () => { if (document.visibilityState === 'visible') void load(); };
    window.addEventListener('focus', onVis);
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(id); window.removeEventListener('focus', onVis); document.removeEventListener('visibilitychange', onVis); };
  }, [load]);

  const mode = user ? normalizeMode(user.role, modeKey || '') : 'study';
  const modes = user ? modeOptions(user.role) : [];
  const viewRole = user ? viewRoleOf(user.role, mode) : 'student';
  const menus = useMemo(() => (user ? getMenuGroups(user.role, mode) : []), [user, mode]);
  // 当前页面是否在当前视角模式下可访问；不可访问时自动回到首页（首页一定可见），不展示 403 页
  const allowed = !user || canAccessPath(user.role, mode, cleanPath);

  useEffect(() => {
    if (!user || loading) return;
    if (!canAccessPath(user.role, mode, cleanPath) && cleanPath !== '/') {
      router.replace('/');
    }
  }, [user, mode, cleanPath, loading, router]);

  const setMode = useCallback((next: string) => {
    if (!user) return;
    const normalized = normalizeMode(user.role, next);
    setModeKey(normalized);
    try { localStorage.setItem(MODE_KEY, normalized); } catch { /* ignore */ }
    // 切换模式后若当前页在新模式下无权限，直接回首页并刷新左侧菜单
    if (!canAccessPath(user.role, normalized, cleanPathRef.current) && cleanPathRef.current !== '/') {
      router.replace('/');
    }
  }, [user, router]);

  const logout = useCallback(async () => {
    try { await authApi('/logout', { method: 'POST' }); } catch { /* ignore */ }
    setUser(null);
    router.replace('/login');
  }, [router]);

  return (
    <Ctx.Provider value={{ user, loading, allowed, mode, modes, viewRole, menus, setMode, refresh: load, logout }}>
      {children}
    </Ctx.Provider>
  );
}
