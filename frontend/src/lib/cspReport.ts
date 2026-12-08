/** Resumo de relatórios de violação de CSP, nos dois formatos do navegador. */

export interface Violation {
  directive: string;
  blocked: string;
  page: string;
  sample?: string;
}

function pathOnly(url: unknown): string {
  if (typeof url !== "string") return "";
  try {
    // Só o caminho: a query pode ter dado do usuário.
    return new URL(url).pathname;
  } catch {
    return url.slice(0, 100);
  }
}

function blockedOf(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.origin + url.pathname;
  } catch {
    return value.slice(0, 100); // 'inline', 'eval', 'data' etc.
  }
}

export function summarize(body: unknown): Violation[] {
  const items = Array.isArray(body) ? body : [body];
  const out: Violation[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const legacy = (item as Record<string, unknown>)["csp-report"] as Record<string, unknown> | undefined;
    const modern = (item as Record<string, unknown>).body as Record<string, unknown> | undefined;
    const r = legacy ?? modern;
    if (!r) continue;
    out.push({
      directive: String(r["effective-directive"] ?? r.effectiveDirective ?? r["violated-directive"] ?? ""),
      blocked: blockedOf(r["blocked-uri"] ?? r.blockedURL),
      page: pathOnly(r["document-uri"] ?? r.documentURL),
      sample: typeof (r["script-sample"] ?? r.sample) === "string"
        ? String(r["script-sample"] ?? r.sample).slice(0, 80)
        : undefined,
    });
  }
  return out.slice(0, 20);
}

