const { execSync } = require("node:child_process");

const { resolveApiUrl } = require("./apiUrl.config");

// Fora da Vercel, nunca a API de produção (ver apiUrl.config.js).
const apiUrl = resolveApiUrl({ configured: process.env.NEXT_PUBLIC_API_URL, isVercel: process.env.VERCEL === "1" });
if (apiUrl.overridden) {
  console.warn(`[loadup] NEXT_PUBLIC_API_URL não é local e este build não é da Vercel: usando ${apiUrl.url}.`);
}
process.env.NEXT_PUBLIC_API_URL = apiUrl.url;

/**
 * Hash git da pasta do front: só muda quando o front muda, então um push que
 * mexe só no backend (a Vercel refaz o build mesmo assim) não oferece
 * "Nova versão" à toa. Sem git no build, o commit; sem nada, o instante.
 */
function appVersion() {
  try {
    return execSync("git rev-parse HEAD:./", { cwd: __dirname, stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim()
      .slice(0, 12);
  } catch {
    return (process.env.VERCEL_GIT_COMMIT_SHA || Date.now().toString(36)).slice(0, 12);
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Versão do front, usada na URL do service worker (I21): mudando a URL, o
  // navegador instala o worker novo e oferece "Atualizar".
  env: { NEXT_PUBLIC_APP_VERSION: appVersion(), NEXT_PUBLIC_API_URL: apiUrl.url },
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
