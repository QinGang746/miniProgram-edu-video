'use client';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card" style={{ margin: 24 }}>
      <h2 className="card-title">页面加载异常</h2>
      <p className="error-text">{error?.message || '未知错误'}</p>
      <button className="btn mt-12" onClick={() => reset()}>重试</button>
    </div>
  );
}
