import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="center-page" style={{ flexDirection: 'column', gap: 12 }}>
      <h1 style={{ margin: 0 }}>页面不存在</h1>
      <Link className="btn" href="/">返回首页</Link>
    </div>
  );
}
