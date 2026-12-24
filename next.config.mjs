/** @type {import('next').NextConfig} */
const backendUrl = (process.env.BACKEND_URL ?? "http://localhost:5000").replace(
  /\/$/,
  "",
);

const nextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/auth/:path*",
        destination: `${backendUrl}/api/auth/:path*`,
      },
      { source: "/api/backend/:path*", destination: `${backendUrl}/:path*` },
    ];
  },
};

export default nextConfig;
