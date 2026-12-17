'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, mediaUrl } from '@/lib/client/api';

export default function VideoPage() {
  const params = useParams<{ id: string }>();
  const { user, viewRole, loading } = useAuth();
  const id = Number(params?.id);
  const [video, setVideo] = useState<any>(null);
  const [err, setErr] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastProgressSaved = useRef(0);

  const load = useCallback(() => {
    if (!id || !user) return;
    backendApi<any>(`/videos/${id}`).then(setVideo).catch(e => setErr(e.message));
  }, [id, user]);

  useEffect(() => { if (!loading && user) load(); }, [load, loading, user]);

  const stopSession = useCallback(async () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (sessionRef.current) {
      const sid = sessionRef.current;
      sessionRef.current = null;
      try { await backendApi('/time/session/end', { method: 'POST', body: { sessionId: sid } }); } catch {}
    }
  }, []);

  useEffect(() => () => { void stopSession(); }, [stopSession]);

  async function onPlay() {
    if (!video || !video.access?.allowed) return;
    if (video.access?.timeRequired && !video.access?.vipExempt && !sessionRef.current) {
      try {
        const res = await backendApi<any>('/time/session/start', { method: 'POST', body: { videoId: id } });
        sessionRef.current = res.sessionId;
        setMessage(res.exhausted ? '阅读时长不足' : `阅读时长剩余 ${Math.floor((res.balance || 0) / 60)} 分钟`);
        if (res.exhausted) { videoRef.current?.pause(); return; }
        timerRef.current = setInterval(async () => {
          if (!sessionRef.current) return;
          try {
            const hb = await backendApi<any>('/time/session/heartbeat', { method: 'POST', body: { sessionId: sessionRef.current, deltaSeconds: 5 } });
            if (hb.exhausted) {
              videoRef.current?.pause();
              setMessage('阅读时长已用完，请先领取时长或开通 VIP');
              await stopSession();
            }
          } catch {}
        }, 5000);
      } catch (e: any) {
        setMessage(e.message || '无法开始播放'); videoRef.current?.pause();
      }
    }
  }

  function onTimeUpdate() {
    const el = videoRef.current;
    if (!el || !video) return;
    const now = Date.now();
    if (now - lastProgressSaved.current < 10_000) return;
    lastProgressSaved.current = now;
    backendApi('/learning/record', { method: 'POST', body: { videoId: id, progress: Math.floor(el.currentTime), duration: Math.floor(el.duration || video.duration || 0) } }).catch(() => {});
  }

  async function unlock() {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      await backendApi(`/videos/${id}/unlock`, { method: 'POST', body: {} });
      setMessage('解锁成功');
      load();
    } catch (e: any) { setMessage(e.message || '解锁失败'); }
    finally { setBusy(false); }
  }

  if (err) return <div className="card error-text">{err}</div>;
  if (!video) return <div className="empty">加载中…</div>;
  const access = video.access || {};
  const isOwner = viewRole === 'teacher' && (user?.role === 9 || Number(video.teacherId) === Number(user?.id));
  const playable = !!video.videoUrl && access.allowed !== false && !access.locked;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>{video.title}</h1>
          <p>{video.teacherName} · {video.courseTitle} · {video.gradeName} · {video.subjectName}</p>
        </div>
        <Link className="btn btn-light btn-sm" href={`/courses/${video.courseId}`}>查看课程</Link>
      </div>
      <div className="card">
        {playable ? (
          <video ref={videoRef} controls src={mediaUrl(video.videoUrl)} style={{ width: '100%', maxHeight: 520, background: '#000', borderRadius: 12 }} onPlay={onPlay} onPause={stopSession} onTimeUpdate={onTimeUpdate} />
        ) : (
          <div className="empty" style={{ padding: 50, background: '#0f172a', color: '#cbd5e1', borderRadius: 12 }}>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{access.locked ? (access.reason || '视频未解锁') : '暂无可播放视频'}</div>
            {access.locked ? (
              <div>
                <button className="btn mt-12" onClick={unlock} disabled={busy}>{busy ? '处理中…' : (video.accessType === 1 ? '去领取阅读时长 / 开通 VIP' : '模拟支付解锁')}</button>
                <div className="small muted mt-12">当前为模拟支付环境，不会真实扣款</div>
              </div>
            ) : null}
          </div>
        )}
        <div className="row wrap mt-12">
          <span className="badge blue">{video.accessText || access.accessText || '免费'}</span>
          {access.owner ? <span className="badge purple">老师/管理员</span> : null}
          {access.timeRequired && !access.vipExempt ? <span className="badge orange">VIP 视频：按播放时长扣减阅读时长</span> : null}
          <span className="badge gray">{video.views} 次播放</span>
          {message ? <span className="small success-text">{message}</span> : null}
        </div>
        {isOwner ? (
          <div className="row wrap mt-12">
            <Link className="btn btn-sm" href={`/teacher/upload?courseId=${video.courseId}`}>上传视频</Link>
            <Link className="btn btn-light btn-sm" href={`/teacher/videos`}>管理视频</Link>
          </div>
        ) : null}
      </div>
      <div className="card">
        <div className="card-title">课程简介</div>
        <p className="pre muted" style={{ margin: 0 }}>{video.description || '暂无简介'}</p>
      </div>
    </div>
  );
}
