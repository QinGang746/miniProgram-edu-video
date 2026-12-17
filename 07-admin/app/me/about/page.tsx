export default function AboutPage() {
  return (
    <div>
      <div className="page-head"><div><h1>关于微课学堂</h1><p>后台管理系统</p></div></div>
      <div className="card">
        <h2 className="card-title">微课学堂 · 教育视频与班级作业</h2>
        <p className="muted">所有用户都可以浏览公开课程与教学视频；老师上传视频、创建班级、布置作业；学生在班级内查看并提交作业；管理员审核老师、管理用户与平台内容。</p>
        <table className="table mt-12">
          <tbody>
            <tr><th style={{ width: 120 }}>后台架构</th><td>Next.js 16 App Router + TypeScript + MySQL 直连会话 + BFF 代理</td></tr>
            <tr><th>业务服务</th><td>统一由 05-server Express API 提供权限与数据规则</td></tr>
            <tr><th>登录方式</th><td>用户名 / 手机号 + 小程序个人 6 位验证码（每 10 分钟刷新）</td></tr>
            <tr><th>访问地址</th><td>https://www.qg1601.top/admin/</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
