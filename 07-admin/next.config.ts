import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  basePath: '/admin',
  serverExternalPackages: ['mysql2'],
  allowedDevOrigins: ['localhost', '127.0.0.1', '192.168.31.*', '172.20.10.*'],
  logging: { browserToTerminal: false },
  output: 'standalone',
};

export default nextConfig;
