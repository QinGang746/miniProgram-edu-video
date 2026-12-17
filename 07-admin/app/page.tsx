'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, formatDate, gradeName } from '@/lib/client/api';

export default function HomePage() {
  const { user, viewRole, loading } = useAuth();
  const [data, setData] = useState<any>({});
  const [err, setErr] = useState('');

  useEffect(() => {
    if (loading || !user) return;
    let alive = true;
    setErr('');
    (async () => {
      try {
        if (viewRole === 'student') {
          const grade = Number(user.grade) || 8;
          const [courses, videos, classes, homework, plan, time] = await Promise.all([
            backendApi<any[]>(`/courses?grade=${grade}`),
            backendApi<any[]>(`/videos?grade=${grade}&limit=6`),
            backendApi<any[]>('/classes'),
            backendApi<any>('/homework?page=1&pageSize=5'),
            backendApi<any>('/study-plan').catch(() => ({ plan: null, progress: null })),
            backendApi<any>('/time/account').catch(() => ({ balanceSeconds: 0 })),
          ]);
          if (alive) setData({ courses, videos, classes, homework: homework.list || [], plan, time });
        } else if (viewRole === 'teacher') {
          const [stats, videos, classes, homework] = await Promise.all([
            backendApi<any>('/teacher/stats'),
            backendApi<any[]>('/teacher/videos'),
            backendApi<any[]>('/classes'),
            backendApi<any>('/homework?page=1&pageSize=5'),
          ]);
          if (alive) setData({ stats, videos, classes, homework: homework.list || [] });
        } else {
          const [stats, teachers, pendingUsers] = await Promise.all([
            backendApi<any>('/admin/stats'),
            backendApi<any>('/admin/teachers?page=1&pageSize=5'),
            backendApi<any>('/admin/users?page=1&pageSize=5&status=1'),
          ]);
          if (alive) setData({ stats, teachers: teachers.list || [], usersTotal: pendingUsers.total });
        }
      } catch (e: any) {
        if (alive) setErr(e?.message || '加载失败');
      }
    })();
    return () => { alive = false; };
  }, [user, viewRole, loading]);

  if (loading || !user) return <div>加载中…</div>;

  return (
    <div>
      <div className="hero">
        <h1>你好，{user.nickname || user.username}</h1>
        <p>{user.roleName} · {viewRole === 'student' ? '学习模式' : viewRole === 'teacher' ? '老师模式' : '管理员模式'}</p>
        {viewRole === 'student' ? (
          <div className="hero-stats">
            <div className="hero-stat"><b>{data.classes?.length || 0}</b><span>我的班级</span></div>
            <div className="hero-stat"><b>{data.homework?.length || 0}</b><span>最近作业</span></div>
            <div className="hero-stat"><b>{gradeName(user.grade) || '未设置年级'}</b><span>当前年级</span></div>
            <div className="hero-stat"><b>{Math.floor((data.time?.balanceSeconds || 0) / 60)} 分钟</b><span>阅读时长</span></div>
          </div>
        ) : viewRole === 'teacher' ? (
          <div className="hero-stats">
            <div className="hero-stat"><b>{data.stats?.videoCount || 0}</b><span>我的视频</span></div>
            <div className="hero-stat"><b>{data.stats?.classCount || 0}</b><span>我的班级</span></div>
            <div className="hero-stat"><b>{data.stats?.pendingGrade || 0}</b><span>待批改</span></div>
            <div className="hero-stat"><b>{data.stats?.studentCount || 0}</b><span>学生数</span></div>
          </div>
        ) : (
          <div className="hero-stats">
            <div className="hero-stat"><b>{data.stats?.userCount || 0}</b><span>平台用户</span></div>
            <div className="hero-stat"><b>{data.stats?.teacherCount || 0}</b><span>入驻老师</span></div>
            <div className="hero-stat"><b>{data.stats?.pendingTeacher || 0}</b><span>待审核老师</span></div>
            <div className="hero-stat"><b>{data.stats?.videoCount || 0}</b><span>视频</span></div>
            <div className="hero-stat"><b>{data.stats?.classCount || 0}</b><span>班级</span></div>
          </div>
        )}
      </div>
      {err ? <div className="card error-text">{err}</div> : null}

      {viewRole === 'student' ? (
        <>
          {data.plan?.plan ? (
            <div className="card mt-16">
              <div className="row-between">
                <h2 className="card-title" style={{ margin: 0 }}>我的学习计划</h2>
                <Link className="btn btn-light btn-sm" href={`/me/plan`}>查看计划</Link>
              </div>
              <div className="row wrap mt-12">
                <span className="badge blue">目标 {data.plan.plan.targetScore} 分</span>
                <span className="badge green">当前 {data.plan.progress?.currentScore ?? 0} 分</span>
                <span className="badge gray">本周视频 {data.plan.progress?.weeklyVideosDone || 0}/{data.plan.plan.weeklyVideos || 0}</span>
              </div>
            </div>
          ) : null}
          <div className="grid grid-2 mt-16">
            <div className="card">
              <div className="row-between"><h2 className="card-title" style={{ margin: 0 }}>最新课程</h2><Link className="btn btn-light btn-sm" href={`/courses`}>全部课程</Link></div>
              <div className="mt-12">
                {(data.courses || []).slice(0, 5).map((c: any) => (
                  <Link key={c.id} className="list-item" href={`/courses/${c.id}`}>
                    <div className="list-main"><b>{c.title}</b><span>{c.subjectName} · {gradeName(c.grade)} · {c.teacherName} · {c.videoCount || 0} 节</span></div>
                  </Link>
                ))}
                {!(data.courses || []).length ? <div className="empty">当前年级暂无课程</div> : null}
              </div>
            </div>
            <div className="card">
              <div className="row-between"><h2 className="card-title" style={{ margin: 0 }}>最新视频</h2><Link className="btn btn-light btn-sm" href={`/courses`}>去课程中心</Link></div>
              <div className="mt-12">
                {(data.videos || []).slice(0, 6).map((v: any) => (
                  <Link key={v.id} className="list-item" href={`/videos/${v.id}`}>
                    <div className="list-main"><b>{v.title}</b><span>{v.teacherName} · {v.accessText || '免费'} · {v.gradeName || ''}</span></div>
                  </Link>
                ))}
                {!(data.videos || []).length ? <div className="empty">暂无公开视频</div> : null}
              </div>
            </div>
            <div className="card">
              <h2 className="card-title">我的班级</h2>
              {(data.classes || []).map((c: any) => (
                <Link key={c.id} className="list-item" href={`/classes/${c.id}`}>
                  <div className="list-main"><b>{c.name}</b><span>{c.teacherName} · {c.memberCount || 0} 人 · {c.homeworkCount || 0} 份作业</span></div>
                </Link>
              ))}
              {!(data.classes || []).length ? <div className="empty">还没有加入班级</div> : null}
            </div>
            <div className="card">
              <h2 className="card-title">最近作业</h2>
              {(data.homework || []).map((h: any) => (
                <Link key={h.id} className="list-item" href={`/homework/${h.id}`}>
                  <div className="list-main"><b>{h.title}</b><span>{h.className} · {h.subjectName} · 截止 {formatDate(h.deadline) || '不限'}</span></div>
                </Link>
              ))}
              {!(data.homework || []).length ? <div className="empty">暂无作业</div> : null}
            </div>
          </div>
        </>
      ) : null}

      {viewRole === 'teacher' ? (
        <div className="grid grid-2 mt-16">
          <div className="card">
            <h2 className="card-title">快捷操作</h2>
            <div className="row wrap">
              <Link className="btn" href={`/teacher/upload`}>上传视频</Link>
              <Link className="btn btn-light" href={`/classes/create`}>创建班级</Link>
              <Link className="btn btn-light" href={`/teacher/homework/edit`}>布置作业</Link>
              <Link className="btn btn-light" href={`/teacher/videos`}>我的视频</Link>
            </div>
          </div>
          <div className="card">
            <div className="row-between"><h2 className="card-title" style={{ margin: 0 }}>我创建的班级</h2><Link className="btn btn-light btn-sm" href={`/classes`}>全部班级</Link></div>
            <div className="mt-12">
              {(data.classes || []).slice(0, 5).map((c: any) => (
                <Link key={c.id} className="list-item" href={`/classes/${c.id}`}>
                  <div className="list-main"><b>{c.name}</b><span>{gradeName(c.grade)} · {c.memberCount || 0} 人 · 邀请码 {c.inviteCode}</span></div>
                </Link>
              ))}
              {!(data.classes || []).length ? <div className="empty">还没有创建班级</div> : null}
            </div>
          </div>
          <div className="card">
            <div className="row-between"><h2 className="card-title" style={{ margin: 0 }}>最近上传</h2><Link className="btn btn-light btn-sm" href={`/teacher/videos`}>管理</Link></div>
            <div className="mt-12">
              {(data.videos || []).slice(0, 6).map((v: any) => (
                <div key={v.id} className="list-item">
                  <div className="list-main"><b>{v.title}</b><span>{v.statusText} · {v.accessText} · {v.views || 0} 次播放</span></div>
                </div>
              ))}
              {!(data.videos || []).length ? <div className="empty">还没有上传视频</div> : null}
            </div>
          </div>
          <div className="card">
            <h2 className="card-title">最近作业</h2>
            {(data.homework || []).map((h: any) => (
              <Link key={h.id} className="list-item" href={`/homework/${h.id}`}>
                <div className="list-main"><b>{h.title}</b><span>{h.className} · 待批改 {h.pendingCount || 0}</span></div>
              </Link>
            ))}
            {!(data.homework || []).length ? <div className="empty">还没有布置作业</div> : null}
          </div>
        </div>
      ) : null}

      {viewRole === 'admin' ? (
        <div className="grid grid-2 mt-16">
          <div className="card">
            <div className="row-between"><h2 className="card-title" style={{ margin: 0 }}>待审核老师</h2><Link className="btn btn-light btn-sm" href={`/review`}>去审核</Link></div>
            <div className="mt-12">
              {(data.teachers || []).filter((t: any) => Number(t.auditStatus) === 1).map((t: any) => (
                <div key={t.id} className="list-item">
                  <div className="list-main"><b>{t.nickname} · {t.subjectName || ''}</b><span>{gradeName(t.grade)} · {formatDate(t.createdAt)} 提交</span></div>
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <h2 className="card-title">平台管理</h2>
            <div className="row wrap">
              <Link className="btn" href={`/review`}>老师审核</Link>
              <Link className="btn btn-light" href={`/users`}>用户管理</Link>
              <Link className="btn btn-light" href={`/classes`}>全部班级</Link>
              <Link className="btn btn-light" href={`/homework`}>全部作业</Link>
            </div>
            <p className="small muted mt-12">用户管理支持按用户名 / 手机号 / 昵称搜索、筛选与启用禁用。</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
