import { roleKeyOf, viewRoleOf, type ModeKey, type RoleKey, type ViewRole } from './modes';

export type MenuItem = { key: string; title: string; path: string; icon: string; group: string };
export type MenuGroup = { group: string; title: string; items: MenuItem[] };

const ITEMS: Record<string, { title: string; path: string; icon: string }> = {
  home: { title: '首页', path: '/', icon: 'home' },
  courses: { title: '课程中心', path: '/courses', icon: 'menu_book' },
  homework: { title: '作业', path: '/homework', icon: 'assignment' },
  classes: { title: '班级', path: '/classes', icon: 'groups' },
  me: { title: '我的', path: '/me', icon: 'person' },
  plan: { title: '学习计划', path: '/me/plan', icon: 'event_note' },
  time: { title: '阅读时长', path: '/me/time', icon: 'schedule' },
  history: { title: '学习记录', path: '/me/history', icon: 'history' },
  vip: { title: 'VIP 权益', path: '/vip', icon: 'workspace_premium' },
  purchases: { title: '我的已购', path: '/me/purchases', icon: 'receipt_long' },
  loginCode: { title: '登录验证码', path: '/me/login-code', icon: 'password' },
  account: { title: '账号资料', path: '/me/account', icon: 'badge' },
  about: { title: '关于', path: '/me/about', icon: 'info' },

  upload: { title: '上传视频', path: '/teacher/upload', icon: 'cloud_upload' },
  videos: { title: '我的视频', path: '/teacher/videos', icon: 'video_library' },
  homeworkEdit: { title: '布置作业', path: '/teacher/homework/edit', icon: 'post_add' },
  review: { title: '老师审核', path: '/review', icon: 'how_to_reg' },
  users: { title: '用户管理', path: '/users', icon: 'manage_accounts' },
};

function item(group: string, key: keyof typeof ITEMS): MenuItem {
  return { key, group, ...ITEMS[key] };
}

export function getMenuGroups(role: number, mode: ModeKey): MenuGroup[] {
  const rk: RoleKey = roleKeyOf(role);
  const view: ViewRole = viewRoleOf(role, mode);

  const learning: MenuGroup[] = [
    {
      group: 'learn',
      title: '学习',
      items: [item('learn', 'home'), item('learn', 'courses'), item('learn', 'homework'), item('learn', 'classes')],
    },
    {
      group: 'mine',
      title: '我的',
      items: [
        item('mine', 'me'),
        item('mine', 'plan'),
        item('mine', 'time'),
        item('mine', 'history'),
        ...(rk !== 'admin' ? [item('mine', 'vip'), item('mine', 'purchases')] : []),
        item('mine', 'loginCode'),
        item('mine', 'account'),
        item('mine', 'about'),
      ],
    },
  ];

  if (view === 'student') return learning;

  const teacherMenus: MenuGroup[] = [
    {
      group: 'teach',
      title: '教学管理',
      items: [
        item('teach', 'home'),
        item('teach', 'upload'),
        item('teach', 'videos'),
        item('teach', 'homework'),
        item('teach', 'homeworkEdit'),
        item('teach', 'classes'),
      ],
    },
    {
      group: 'mine',
      title: '我的',
      items: [item('mine', 'me'), item('mine', 'time'), item('mine', 'history'), item('mine', 'loginCode'), item('mine', 'account'), item('mine', 'about')],
    },
  ];

  if (view === 'teacher') return teacherMenus;

  return [
    {
      group: 'admin',
      title: '平台管理',
      items: [item('admin', 'home'), item('admin', 'review'), item('admin', 'users'), item('admin', 'classes'), item('admin', 'homework')],
    },
    {
      group: 'mine',
      title: '我的',
      items: [item('mine', 'me'), item('mine', 'loginCode'), item('mine', 'account'), item('mine', 'about')],
    },
  ];
}

export function canAccessPath(role: number, mode: ModeKey, pathname: string): boolean {
  const clean = pathname.replace(/^\/admin(?=\/|$)/, '') || '/';
  if (['/login', '/403'].includes(clean)) return true;
  const view = viewRoleOf(role, mode);
  const rk = roleKeyOf(role);
  const common = ['/', '/me', '/me/account', '/me/login-code', '/me/about'];
  if (common.some(p => clean === p)) return true;
  if (clean === '/me/plan' || clean === '/me/time' || clean === '/me/history' || clean === '/vip' || clean === '/me/purchases') {
    if (view === 'student') return true;
    if (view === 'teacher') return ['/me/time', '/me/history'].includes(clean);
    return false;
  }
  if (clean.startsWith('/courses') || clean.startsWith('/videos')) return true;
  if (clean.startsWith('/homework')) return true;
  if (clean.startsWith('/classes')) return true;
  if (clean.startsWith('/teacher/')) {
    return view === 'teacher' && (rk === 'teacher' || rk === 'admin');
  }
  if (clean.startsWith('/review') || clean.startsWith('/users')) {
    return view === 'admin' && rk === 'admin';
  }
  return false;
}
