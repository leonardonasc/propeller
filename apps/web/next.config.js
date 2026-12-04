/* global process */
/** @type {import('next').NextConfig} */
const nextConfig = {
    serverExternalPackages: ["ioredis", "ws"],
    rewrites() {
        return [
            {
                source: '/api/auth/:path*',
                destination: `${process.env.API_URL}/api/auth/:path*`
            },
            {
                source: '/api/:path*',
                destination: `${process.env.API_URL}/:path*`
            }
        ];
    }
};

export default nextConfig;
