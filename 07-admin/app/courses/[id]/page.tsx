'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, gradeName } from '@/lib/client/api';

export default function CourseDetailPage() {
  const params = useParams<{ id: string }>();
  const { user, viewRole, loading } = useAuth();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const id = Number(params?.id);

  useEffect(() => {
    if (loading || !user || !id) return;
    backendApi<any>(`/courses/${id}`).then(setData).catch(e => setErr(e.message));
  }, [id, user, loading]);

  if (err) return <div className="card error-text">{err}</div>;
  if (!data) return <div className="empty">加载中…</div>;
  const course = data.course || {};
  const videos = data.videos || [];
  const isOwner = viewRole === 'teacher' && Number(course.teacherId) === Number(user?.id);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>{course.title}</h1>
          <p>{course.subjectName} · {gradeName(course.grade)} · {course.teacherName}</p>
        </div>
        <Link className="btn btn-light btn-sm" href={`/courses`}>返回课程列表</Link>
      </div>
      <div className="card">
        <div className="card-title">课程简介</div>
        <p className="pre muted" style={{ margin: 0 }}>{course.intro || '暂无简介'}</p>
        {isOwner ? (
          <div className="row wrap mt-12">
            <Link className="btn btn-sm" href={`/teacher/upload?courseId=${course.id}`}>上传视频</Link>
            <Link className="btn btn-light btn-sm" href={`/teacher/videos`}>管理我的视频</Link>
          </div>
        ) : null}
      </div>
      <div className="card">
        <div className="card-title">课程视频（{videos.length}）</div>
        <div className="list">
          {videos.map((v: any) => (
            <Link key={v.id} className="list-item" href={`/videos/${v.id}`}>
              <div className="row-between wrap">
                <div className="list-main"><b>{v.title}</b><span>{v.teacherName} · {v.views || 0} 次播放 · {v.gradeName || ''}</span></div>
                <span className={`badge ${v.access?.locked ? 'orange' : 'green'}`}>{v.access?.accessText || '可观看'}</span>
              </div>
            </Link>
          ))}
          {!videos.length ? <div className="empty">课程视频准备中</div> : null}
        </div>
      </div>
    </div>
  );
}
