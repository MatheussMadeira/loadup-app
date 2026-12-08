import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { config, middleware } from "./middleware";

afterEach(() => vi.unstubAllEnvs());

const nonceOf = (csp: string) => /'nonce-([^']+)'/.exec(csp)?.[1];

describe("middleware da CSP", () => {
  it("Report-Only por padrão, com nonce novo a cada requisição", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.com/");
    const a = middleware(new NextRequest("https://app.example.com/home"));
    const b = middleware(new NextRequest("https://app.example.com/home"));

    const cspA = a.headers.get("Content-Security-Policy-Report-Only")!;
    const cspB = b.headers.get("Content-Security-Policy-Report-Only")!;
    expect(a.headers.get("Content-Security-Policy")).toBeNull();
    expect(nonceOf(cspA)).toBeTruthy();
    expect(nonceOf(cspA)).not.toBe(nonceOf(cspB));
    expect(cspA).toContain("connect-src 'self' https://api.example.com");
    expect(a.headers.get("Reporting-Endpoints")).toBe('csp="/api/csp-report"');
  });

  it("repassa o nonce na requisição para o Next aplicar nos <script>", () => {
    const res = middleware(new NextRequest("https://app.example.com/home"));
    const csp = res.headers.get("Content-Security-Policy-Report-Only")!;
    // NextResponse.next({ request: { headers } }) sinaliza os cabeçalhos
    // sobrescritos com o prefixo x-middleware-request-.
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(nonceOf(csp));
    expect(res.headers.get("x-middleware-request-content-security-policy-report-only")).toBe(csp);
  });

  it("CSP_ENFORCE=true troca para a política valendo", () => {
    vi.stubEnv("CSP_ENFORCE", "true");
    const res = middleware(new NextRequest("https://app.example.com/home"));
    expect(res.headers.get("Content-Security-Policy")).toContain("'strict-dynamic'");
    expect(res.headers.get("Content-Security-Policy-Report-Only")).toBeNull();
  });

  it("não roda em arquivos estáticos, API e service worker", () => {
    const source = new RegExp(`^${config.matcher[0].source}$`);
    for (const path of ["/_next/static/chunks/a.js", "/api/csp-report", "/sw.js", "/icons/icon-512.png", "/manifest.webmanifest"]) {
      expect(source.test(path)).toBe(false);
    }
    for (const path of ["/", "/home", "/train", "/login"]) {
      expect(source.test(path)).toBe(true);
    }
  });
});
