import { NextRequest, NextResponse } from "next/server";

import { buildCsp, CSP_REPORT_PATH, cspHeaderName, originOf } from "@/lib/csp";

/**
 * Gera um nonce por requisição e aplica a CSP (M2).
 *
 * O cabeçalho vai também na requisição: é de lá que o Next lê o nonce para
 * colocá-lo nos próprios <script> (funciona com o Report-Only também).
 */
export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const enforce = process.env.CSP_ENFORCE === "true";
  const headerName = cspHeaderName(enforce);
  const csp = buildCsp({
    nonce,
    apiOrigin: originOf(process.env.NEXT_PUBLIC_API_URL),
    dev: process.env.NODE_ENV === "development",
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set(headerName, csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(headerName, csp);
  // report-to (Chrome/Edge) aponta para este grupo; report-uri cobre os demais.
  response.headers.set("Reporting-Endpoints", `csp="${CSP_REPORT_PATH}"`);
  return response;
}

export const config = {
  matcher: [
    {
      // Só páginas: arquivos estáticos, rotas de API e o service worker não
      // precisam de nonce.
      source:
        "/((?!api/|_next/static|_next/image|icons/|splash/|sw\\.js|favicon\\.ico|manifest\\.webmanifest).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
