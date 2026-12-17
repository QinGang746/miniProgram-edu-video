import './globals.css';
import AppShell from '@/components/AppShell';

export const metadata = {
  title: '微课学堂 · 后台管理系统',
  description: '微课学堂后台管理系统',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
