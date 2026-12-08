import { describe, expect, it } from "vitest";

import { buildCsp, cspHeaderName, originOf } from "./csp";
import { summarize } from "./cspReport";

const directive = (csp: string, name: string) =>
  csp.split("; ").find((d) => d.startsWith(`${name} `))?.slice(name.length + 1).split(" ") ?? [];

describe("buildCsp", () => {
  const prod = buildCsp({ nonce: "abc123", apiOrigin: "https://api.example.com" });

  it("scripts só com nonce + strict-dynamic, sem unsafe-inline nem eval em produção", () => {
    const script = directive(prod, "script-src");
    expect(script).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'"]);
    expect(prod).not.toContain("'unsafe-eval'");
  });

  it("connect-src limita para onde o app pode mandar dados: o site e a API", () => {
    expect(directive(prod, "connect-src")).toEqual(["'self'", "https://api.example.com"]);
  });

  it("libera só o necessário para imagens: miniaturas do YouTube, data: e blob:", () => {
    expect(directive(prod, "img-src")).toEqual(["'self'", "data:", "blob:", "https://img.youtube.com"]);
  });

  it("bloqueia frames, plugins e base/form para fora", () => {
    expect(directive(prod, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(prod, "frame-src")).toEqual(["'none'"]);
    expect(directive(prod, "object-src")).toEqual(["'none'"]);
    expect(directive(prod, "base-uri")).toEqual(["'self'"]);
    expect(directive(prod, "form-action")).toEqual(["'self'"]);
  });

  it("manda relatórios para /api/csp-report", () => {
    expect(directive(prod, "report-uri")).toEqual(["/api/csp-report"]);
    expect(directive(prod, "report-to")).toEqual(["csp"]);
  });

  it("em dev libera eval e o websocket do hot reload", () => {
    const dev = buildCsp({ nonce: "n", dev: true });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(directive(dev, "connect-src")).toEqual(expect.arrayContaining(["ws:", "wss:"]));
  });

  it("sem API configurada, connect-src fica só no próprio site", () => {
    expect(directive(buildCsp({ nonce: "n" }), "connect-src")).toEqual(["'self'"]);
  });
});

describe("originOf", () => {
  it("devolve só a origem", () => {
    expect(originOf("https://loadup-app-4aev.onrender.com/api/v1?x=1")).toBe(
      "https://loadup-app-4aev.onrender.com",
    );
    expect(originOf("http://localhost:3000")).toBe("http://localhost:3000");
  });

  it("recusa valores que não são http(s)", () => {
    expect(originOf("javascript:alert(1)")).toBeNull();
    expect(originOf("not a url")).toBeNull();
    expect(originOf(undefined)).toBeNull();
  });
});

describe("cspHeaderName", () => {
  it("Report-Only até CSP_ENFORCE", () => {
    expect(cspHeaderName(false)).toBe("Content-Security-Policy-Report-Only");
    expect(cspHeaderName(true)).toBe("Content-Security-Policy");
  });
});

describe("summarize (relatórios de violação)", () => {
  it("formato report-uri (application/csp-report), sem a query da página", () => {
    const out = summarize({
      "csp-report": {
        "document-uri": "https://app.example.com/train?token=segredo",
        "effective-directive": "script-src-elem",
        "blocked-uri": "https://evil.example.com/x.js?q=1",
      },
    });
    expect(out).toEqual([
      { directive: "script-src-elem", blocked: "https://evil.example.com/x.js", page: "/train", sample: undefined },
    ]);
  });

  it("formato report-to (application/reports+json)", () => {
    const out = summarize([
      {
        type: "csp-violation",
        body: {
          documentURL: "https://app.example.com/home",
          effectiveDirective: "connect-src",
          blockedURL: "https://outra-api.com/coleta",
          sample: "",
        },
      },
    ]);
    expect(out[0]).toMatchObject({ directive: "connect-src", blocked: "https://outra-api.com/coleta", page: "/home" });
  });

  it("ignora lixo", () => {
    expect(summarize("x")).toEqual([]);
    expect(summarize([null, 1, {}])).toEqual([]);
  });
});
