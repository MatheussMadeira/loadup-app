import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFixedWindowLimiter } from "@/lib/fixedWindowLimiter";

import { POST } from "./route";

const report = (page = "/home") =>
  JSON.stringify({
    "csp-report": {
      "document-uri": `https://app.example.com${page}`,
      "effective-directive": "script-src-elem",
      "blocked-uri": "https://evil.example.com/a.js",
    },
  });

let ipSeq = 0;
const newIp = () => `203.0.113.${++ipSeq}`;

function post(body: BodyInit, ip: string, headers: Record<string, string> = {}) {
  return POST(
    new NextRequest("https://app.example.com/api/csp-report", {
      method: "POST",
      body,
      headers: { "content-type": "application/csp-report", "x-forwarded-for": ip, ...headers },
    }),
  );
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe("POST /api/csp-report", () => {
  it("loga o resumo e responde 204", async () => {
    const res = await post(report("/train"), newIp());
    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("[csp] script-src-elem bloqueou https://evil.example.com/a.js em /train"));
  });

  it("corpo acima de 8 KB é descartado sem log (Content-Length declarado)", async () => {
    const big = "x".repeat(8 * 1024 + 1);
    const res = await post(big, newIp(), { "content-length": String(big.length) });
    expect(res.status).toBe(413);
    expect(warn).not.toHaveBeenCalled();
  });

  it("corpo acima de 8 KB sem Content-Length (stream) também é descartado", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 10; i++) controller.enqueue(new Uint8Array(1024).fill(120));
        controller.close();
      },
    });
    const req = new NextRequest("https://app.example.com/api/csp-report", {
      method: "POST",
      body: stream,
      headers: { "x-forwarded-for": newIp() },
      // @ts-expect-error duplex é exigido pelo undici para corpo em stream
      duplex: "half",
    });
    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(warn).not.toHaveBeenCalled();
  });

  it("acima de 30 por minuto do mesmo IP: descarta sem log; outro IP segue", async () => {
    const ip = newIp();
    for (let i = 0; i < 30; i++) expect((await post(report(), ip)).status).toBe(204);
    warn.mockClear();

    const over = await post(report(), ip);
    expect(over.status).toBe(429);
    expect(warn).not.toHaveBeenCalled();

    expect((await post(report(), newIp())).status).toBe(204);
  });

  it("JSON inválido: 400 sem log", async () => {
    const res = await post("{nao é json", newIp());
    expect(res.status).toBe(400);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("createFixedWindowLimiter", () => {
  it("libera de novo quando a janela vira", () => {
    let t = 0;
    const allow = createFixedWindowLimiter(2, 1000, () => t);
    expect([allow("a"), allow("a"), allow("a")]).toEqual([true, true, false]);
    t = 1000;
    expect(allow("a")).toBe(true);
  });
});
