import Link from 'next/link';
export default function ForbiddenPage() {
  return (
    <div className="center-page" style={{ flexDirection: 'column', gap: 12 }}>
      <h1 style={{ margin: 0, fontSize: 28 }}>403 · 无权限访问</h1>
      <p className="muted">当前账号或视图模式无权访问该页面，请切换模式或返回首页。</p>
      <Link className="btn" href="/">返回首页</Link>
    </div>
  );
}
