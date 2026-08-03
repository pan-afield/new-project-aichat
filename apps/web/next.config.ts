import type { NextConfig } from 'next';

function resolveApiOrigin(): string {
  const configuredOrigin = process.env.API_ORIGIN?.trim();

  if (!configuredOrigin) {
    if (process.env.VERCEL === '1') {
      throw new Error('API_ORIGIN must be configured for Vercel deployments.');
    }

    return 'http://localhost:3001';
  }

  const url = new URL(configuredOrigin);
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('API_ORIGIN must use http or https.');
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error('API_ORIGIN must not include a path, query, or hash.');
  }

  return url.origin;
}

const apiOrigin = resolveApiOrigin();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${apiOrigin}/:path*`,
      },
    ];
  },
};

export default nextConfig;
