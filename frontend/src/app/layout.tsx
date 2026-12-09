import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter, JetBrains_Mono } from "next/font/google";
import { headers } from "next/headers";

import StyledComponentsRegistry from "@/lib/registry";
import splashScreens from "@/lib/pwaSplashScreens.json";
import { THEME_BOOT_SCRIPT } from "@/styles/themePreference";
import "@/styles/tokens.css";
import "@/styles/tokens-punchup.css";
import Providers from "./providers";

// next/font baixa as fontes no build e serve do próprio app: sem Google Fonts
// em tempo de execução (o PWA precisa delas offline e a CSP só permite font-src 'self').
const barlowCondensed = Barlow_Condensed({
  weight: ["600", "700", "800"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-barlow",
});

const inter = Inter({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  weight: ["500", "600"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "Loadup",
  description: "Treino de força para quem luta boxe",
  icons: {
    icon: [{ url: "/icons/favicon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }],
    // 180x180 e o tamanho exato que o iOS usa no icone da tela de inicio.
    apple: "/icons/icon-180.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Loadup",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  // --lu-bg do tema escuro (o ThemeProvider troca para o claro).
  themeColor: "#0A0A0B",
};

// A CSP usa um nonce novo por requisição (src/middleware.ts), e o Next só
// consegue colocá-lo nos <script> de páginas renderizadas na hora. Sem isso as
// páginas seriam pré-geradas no build, sem nonce, e a CSP as bloquearia.
export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Nonce da CSP (middleware): o script do tema roda antes da primeira pintura.
  const nonce = headers().get("x-nonce") ?? undefined;
  return (
    <html lang="pt-BR" data-theme="dark" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* Telas de launch do iOS. Sem elas o app abre com um flash branco
            antes do primeiro paint — o iOS nao usa o background_color do
            manifest, so estas imagens. As resolucoes vivem em
            src/lib/pwaSplashScreens.json, mesma fonte do script que as gera
            (npm run gen:pwa). */}
        {splashScreens.map((screen) => (
          <link
            key={screen.file}
            rel="apple-touch-startup-image"
            href={`/splash/${screen.file}`}
            media={
              `(device-width: ${screen.ptWidth}px) and ` +
              `(device-height: ${screen.ptHeight}px) and ` +
              `(-webkit-device-pixel-ratio: ${screen.dpr}) and ` +
              `(orientation: portrait)`
            }
          />
        ))}
      </head>
      <body
        className={`${barlowCondensed.variable} ${inter.variable} ${jetbrainsMono.variable}`}
      >
        <StyledComponentsRegistry>
          <Providers>{children}</Providers>
        </StyledComponentsRegistry>
      </body>
    </html>
  );
}
