'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { backendApi, BASE, gradeName } from '@/lib/client/api';

const CHUNK_SIZE = 2 * 1024 * 1024;

export default function TeacherUploadPage() {
  const { user, viewRole, loading } = useAuth();
  const search = useSearchParams();
  const presetCourseId = Number(search.get('courseId')) || 0;
  const [grades, setGrades] = useState<number[]>([]);
  const [grade, setGrade] = useState(8);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [courseId, setCourseId] = useState('');
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseSubjectId, setNewCourseSubjectId] = useState('');
  const [showNewCourse, setShowNewCourse] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [accessType, setAccessType] = useState(0);
  const [price, setPrice] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [ticket, setTicket] = useState<any>(null);

  const loadCourses = useCallback(async (g: number) => {
    const list = await backendApi<any[]>('/teacher/courses');
    const own = list.filter((c: any) => Number(c.teacherId) === Number(user?.id) && Number(c.grade) === Number(g));
    setCourses(own);
    if (presetCourseId && own.some(c => Number(c.id) === presetCourseId)) setCourseId(String(presetCourseId));
    else if (own[0]) setCourseId(String(own[0].id));
    else setCourseId('');
  }, [user?.id, presetCourseId]);

  useEffect(() => {
    if (loading || !user) return;
    const all = Array.from({ length: 12 }, (_, i) => i + 1);
    const p = user.role === 9
      ? backendApi<any[]>('/grades').then(list => list.map((g: any) => Number(g.grade))).catch(() => all)
      : backendApi<number[]>('/teacher/grades').catch(() => [7, 8, 9]);
    p.then(list => {
      const gradesList = list.length ? list : all;
      setGrades(gradesList);
      const start = gradesList.includes(8) ? 8 : gradesList[0];
      setGrade(start);
    }).catch(() => setGrades(all));
  }, [user, loading]);

  useEffect(() => {
    if (!grade) return;
    backendApi<any[]>(`/grades/${grade}/subjects`).then(list => {
      setSubjects(list);
      if (list[0] && !newCourseSubjectId) setNewCourseSubjectId(String(list[0].id));
    }).catch(() => setSubjects([]));
    if (user) void loadCourses(grade).catch(() => {});
  }, [grade, user, loadCourses]);

  const selectedCourse = useMemo(() => courses.find((c: any) => String(c.id) === String(courseId)) || null, [courses, courseId]);

  if (user && viewRole !== 'teacher') {
    return <div className="card">请切换到老师模式后上传视频。<Link className="btn btn-light btn-sm" style={{ marginLeft: 10 }} href={`/`}>返回首页</Link></div>;
  }

  async function createCourse() {
    if (!newCourseTitle.trim()) { setErr('请填写课程名称'); return; }
    setErr('');
    try {
      const subjectId = Number(newCourseSubjectId || subjects[0]?.id);
      if (!subjectId) { setErr('请选择学科'); return; }
      const created = await backendApi<any>('/courses', { method: 'POST', body: { subjectId, grade, title: newCourseTitle.trim(), intro: '' } });
      setNewCourseTitle('');
      setShowNewCourse(false);
      await loadCourses(grade);
      setCourseId(String(created.id));
      setMsg('课程创建成功');
    } catch (e: any) { setErr(e.message || '创建课程失败'); }
  }

  async function upload() {
    setErr(''); setMsg('');
    if (!selectedCourse) { setErr('请先选择或创建所属课程'); return; }
    if (!title.trim()) { setErr('请填写视频标题'); return; }
    if (!file) { setErr('请选择视频文件'); return; }
    if ((accessType === 2 || accessType === 3) && String(price).trim() === '') { setErr('请填写价格（0 表示免费）'); return; }
    setUploading(true); setProgress(0);
    try {
      const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
      const init = await backendApi<any>('/upload/init', {
        method: 'POST',
        body: {
          fileName: file.name, fileType: 'video', fileSize: file.size, totalChunks, chunkSize: CHUNK_SIZE,
          subjectId: selectedCourse.subjectId, courseId: selectedCourse.id,
        },
      });
      for (let i = 0; i < totalChunks; i += 1) {
        const blob = file.slice(i * CHUNK_SIZE, Math.min(file.size, (i + 1) * CHUNK_SIZE));
        const fd = new FormData();
        fd.append('uploadId', init.uploadId);
        fd.append('index', String(i));
        fd.append('chunk', blob, `${file.name}.part${i}`);
        await backendApi('/upload/chunk', { method: 'POST', body: fd });
        setProgress(Math.round(((i + 1) / totalChunks) * 100));
      }
      let coverUrl = '';
      if (coverFile) {
        const fd = new FormData();
        fd.append('file', coverFile, coverFile.name);
        const up = await backendApi<any>('/upload/image', { method: 'POST', body: fd });
        coverUrl = up.relativeUrl || up.url || '';
      }
      const body: any = {
        uploadId: init.uploadId, title: title.trim(), description: description.trim(), coverUrl,
        accessType, price: accessType >= 2 ? Number(price || 0) : 0, duration: 0,
      };
      const created = await backendApi<any>('/upload/complete', { method: 'POST', body });
      setMsg(`视频已创建${created.videoId ? `（ID ${created.videoId}）` : ''}，请到「我的视频」上架`);
      setTitle(''); setDescription(''); setPrice(''); setFile(null); if (fileRef.current) fileRef.current.value = '';
    } catch (e: any) {
      setErr(e.message || '上传失败');
    } finally {
      setUploading(false);
    }
  }

  async function createTicket() {
    try {
      const res = await backendApi<any>('/upload/ticket', { method: 'POST', body: {} });
      setTicket(res);
    } catch (e: any) { setErr(e.message || '生成上传码失败'); }
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>上传视频</h1><p>支持浏览器分片上传（2MB/片），也可生成电脑上传码</p></div>
        <Link className="btn btn-light btn-sm" href={`/teacher/videos`}>我的视频</Link>
      </div>
      {err ? <div className="card error-text">{err}</div> : null}
      {msg ? <div className="card success-text">{msg} {msg.includes('我的视频') ? <Link href={`/teacher/videos`}>去上架 →</Link> : null}</div> : null}
      <div className="card">
        <div className="card-title">1. 视频信息</div>
        <div className="grid grid-2">
          <div className="field">
            <label>所属年级</label>
            <select className="input" value={grade} onChange={e => setGrade(Number(e.target.value))}>
              {grades.map(g => <option key={g} value={g}>{gradeName(g)}</option>)}
            </select>
          </div>
          <div className="field">
            <label>所属课程</label>
            <select className="input" value={courseId} onChange={e => setCourseId(e.target.value)}>
              {courses.map((c: any) => <option key={c.id} value={c.id}>{c.subjectName} · {c.title}</option>)}
              {!courses.length ? <option value="">暂无课程，请先新建课程</option> : null}
            </select>
          </div>
        </div>
        <div className="row wrap">
          <button type="button" className="btn btn-light btn-sm" onClick={() => setShowNewCourse(v => !v)}>{showNewCourse ? '收起新建课程' : '新建课程'}</button>
          <span className="small muted">只能向自己的课程上传视频</span>
        </div>
        {showNewCourse ? (
          <div className="card mt-12" style={{ boxShadow: 'none', background: 'var(--a-surface-soft)' }}>
            <div className="grid grid-2">
              <div className="field"><label>学科</label><select className="input" value={newCourseSubjectId} onChange={e => setNewCourseSubjectId(e.target.value)}>{subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
              <div className="field"><label>课程名称</label><input className="input" value={newCourseTitle} onChange={e => setNewCourseTitle(e.target.value)} placeholder="例如：八年级数学同步课" /></div>
            </div>
            <button type="button" className="btn btn-sm" onClick={createCourse}>确认创建课程</button>
          </div>
        ) : null}
        <div className="field mt-12"><label>视频标题</label><input className="input" value={title} onChange={e => setTitle(e.target.value)} placeholder="例如：一次函数的概念" /></div>
        <div className="field"><label>视频简介</label><textarea className="input" rows={3} value={description} onChange={e => setDescription(e.target.value)} /></div>
      </div>
      <div className="card">
        <div className="card-title">2. 观看权限</div>
        <div className="grid grid-2">
          <div className="field">
            <label>权限类型</label>
            <select className="input" value={accessType} onChange={e => setAccessType(Number(e.target.value))}>
              <option value={0}>免费</option>
              <option value={1}>VIP 可看</option>
              <option value={2}>系列课程</option>
              <option value={3}>单个视频</option>
            </select>
          </div>
          {accessType === 2 || accessType === 3 ? (
            <div className="field"><label>价格（元，0 表示免费）</label><input className="input" type="number" value={price} onChange={e => setPrice(e.target.value)} placeholder="例如 99" /></div>
          ) : null}
        </div>
        <div className="small muted">系列：购买当前课程后解锁全部视频；单视频：只购买这一节。</div>
      </div>
      <div className="card">
        <div className="card-title">3. 封面与视频文件</div>
        <div className="grid grid-2">
          <div className="field"><label>封面图（可选）</label><input type="file" accept="image/*" onChange={e => setCoverFile(e.target.files?.[0] || null)} /></div>
          <div className="field"><label>视频文件</label><input ref={fileRef} type="file" accept="video/*" onChange={e => setFile(e.target.files?.[0] || null)} /></div>
        </div>
        {uploading ? (
          <div className="mt-12">
            <div className="small muted">上传中 {progress}%</div>
            <div className="progress mt-8"><div style={{ width: `${progress}%` }} /></div>
          </div>
        ) : null}
        <div className="row wrap mt-12">
          <button type="button" className="btn" disabled={uploading} onClick={upload}>{uploading ? '上传中…' : '开始上传并创建视频'}</button>
          <button type="button" className="btn btn-light" disabled={uploading} onClick={createTicket}>生成电脑上传码</button>
        </div>
        {ticket ? <div className="small mt-12">电脑上传码：<b style={{ fontSize: 18, letterSpacing: 4 }}>{ticket.code}</b>，有效期至 {ticket.expiresAt}，打开 {ticket.webUrl || `${BASE}/../upload`} 输入上传码。</div> : null}
      </div>
      <div className="card small muted">上传完成后视频为草稿状态，请到「我的视频」中点击上架；原有小程序生成的电脑上传码流程仍可继续使用。</div>
    </div>
  );
}
