/** @type {import('next').NextConfig} */
const nextConfig = {
  compiler: {
    styledComponents: true,
  },
  experimental: {
    // Prevents webpack from trying to bundle Node.js-only packages used in
    // the /api/share route (puppeteer-core and the Sparticuz chromium binary).
    serverComponentsExternalPackages: [
      "puppeteer-core",
      "@sparticuz/chromium-min",
    ],
  },
  // Cabeçalhos fixos de segurança (M2). A CSP, que precisa de nonce por
  // requisição, fica no src/middleware.ts. HSTS a Vercel já manda.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
    ];
  },
  async rewrites() {
    if (!process.env.BACKEND_PROXY_TARGET) return [];
    return [
      {
        source: "/backend-api/:path*",
        destination: `${process.env.BACKEND_PROXY_TARGET}/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
