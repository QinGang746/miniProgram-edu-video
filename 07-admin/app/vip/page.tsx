'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { backendApi } from '@/lib/client/api';

export default function VipPage() {
  const { user, loading } = useAuth();
  const [products, setProducts] = useState<any[]>([]);
  const [account, setAccount] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [p, a] = await Promise.all([backendApi<any[]>('/products?type=1'), backendApi<any>('/time/account')]);
      setProducts(p); setAccount(a);
    } catch (e: any) { setMsg(e.message); }
  }
  useEffect(() => { if (!loading && user) void load(); }, [loading, user]);

  if (user && Number(user.role) === 9) return <div className="card">管理员全站视频免费观看，无需开通 VIP。</div>;

  async function buy(product: any) {
    if (!window.confirm(`确认支付 ¥${product.price} 开通「${product.title}」吗？当前为模拟支付环境，不会真实扣款。`)) return;
    setBusy(true); setMsg('');
    try {
      const order = await backendApi<any>('/orders', { method: 'POST', body: { productId: product.id } });
      await backendApi<any>(`/orders/${order.orderNo}/pay`, { method: 'POST', body: {} });
      setMsg('开通/续费成功');
      await load();
    } catch (e: any) { setMsg(e.message || '购买失败'); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <div className="page-head"><div><h1>VIP 权益</h1><p>VIP 会员观看 VIP 视频免阅读时长 · 系列/单视频另购</p></div></div>
      {msg ? <div className="card small">{msg}</div> : null}
      {account ? <div className="card small">当前状态：{account.isVip ? `VIP 会员，有效期至 ${account.vipExpireAt}` : '未开通 VIP'}</div> : null}
      <div className="grid grid-3 mt-16">
        {products.map((p: any) => (
          <div key={p.id} className="card">
            <h2 className="card-title">{p.title}</h2>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#d97706' }}>¥{p.price}</div>
            <div className="small muted mt-8">有效期 {p.durationDays} 天</div>
            <button type="button" className="btn mt-12" disabled={busy} onClick={() => buy(p)}>模拟开通</button>
          </div>
        ))}
        {!products.length ? <div className="card empty">暂无 VIP 商品</div> : null}
      </div>
    </div>
  );
}
