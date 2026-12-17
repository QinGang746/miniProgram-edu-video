export type ModeKey = 'study' | 'work' | 'teacher' | 'manage';
export type ViewRole = 'student' | 'teacher' | 'admin';
export type RoleKey = 'student' | 'teacher' | 'admin';

export type AuthUser = {
  id: number;
  username: string;
  nickname: string;
  avatar: string;
  role: number;
  roleKey: RoleKey;
  roleName: string;
  realName: string;
  subjectId: number | null;
  subjectName?: string;
  bio: string;
  phone: string;
  phoneMasked: string;
  phoneVerified: boolean;
  grade: number | null;
  gradeName?: string;
  auditStatus: number;
  auditRemark: string;
  vipExpireAt: string | null;
  profileCompleted: boolean;
  status: number;
  lastLoginAt?: string | null;
};

export type ModeOption = { key: ModeKey; name: string; desc: string };

export function roleKeyOf(role: number): RoleKey {
  return Number(role) === 9 ? 'admin' : Number(role) === 2 ? 'teacher' : 'student';
}

export function roleNameOf(role: number) {
  return Number(role) === 9 ? '管理员' : Number(role) === 2 ? '老师' : '学生';
}

export function modeOptions(role: number): ModeOption[] {
  const rk = roleKeyOf(role);
  if (rk === 'teacher') {
    return [
      { key: 'study', name: '学习模式', desc: '像学生一样看课学习' },
      { key: 'work', name: '老师模式', desc: '上传视频、班级与作业' },
    ];
  }
  if (rk === 'admin') {
    return [
      { key: 'study', name: '学习模式', desc: '像学生一样看课学习' },
      { key: 'teacher', name: '老师模式', desc: '上传视频、班级与作业' },
      { key: 'manage', name: '管理员模式', desc: '平台与老师审核' },
    ];
  }
  return [{ key: 'study', name: '学习模式', desc: '看课学习' }];
}

export function defaultMode(role: number): ModeKey {
  const rk = roleKeyOf(role);
  if (rk === 'teacher') return 'work';
  if (rk === 'admin') return 'manage';
  return 'study';
}

export function normalizeMode(role: number, saved?: string | null): ModeKey {
  const opts = modeOptions(role);
  const hit = opts.find(o => o.key === saved);
  return hit ? hit.key : defaultMode(role);
}

export function viewRoleOf(role: number, mode: ModeKey): ViewRole {
  const rk = roleKeyOf(role);
  if (rk === 'student') return 'student';
  if (mode === 'study') return 'student';
  if (mode === 'manage' && rk === 'admin') return 'admin';
  if (mode === 'teacher' || mode === 'work') return 'teacher';
  return rk === 'admin' ? 'admin' : 'teacher';
}

export function maskPhone(phone?: string | null) {
  const p = String(phone || '');
  if (!p) return '';
  if (p.length < 7) return p;
  return p.slice(0, 3) + '****' + p.slice(-4);
}
