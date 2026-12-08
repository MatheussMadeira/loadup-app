import { NextRequest, NextResponse } from "next/server";

import { summarize } from "@/lib/cspReport";
import { createFixedWindowLimiter } from "@/lib/fixedWindowLimiter";

/**
 * Recebe as violações de CSP (M2) e grava um resumo no log da Vercel.
 * Aceita os dois formatos: application/csp-report (report-uri) e
 * application/reports+json (report-to). Não guarda nada; só loga.
 *
 * Corpo até 8 KB e 30 relatórios por minuto por IP: o excesso é descartado
 * sem log, para ninguém encher o log da Vercel por aqui.
 */
const MAX_BODY_BYTES = 8 * 1024;
const allow = createFixedWindowLimiter(30, 60_000);

function clientIp(request: NextRequest): string {
  return (
    request.ip ??
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "desconhecido"
  );
}

/** Lê o corpo parando em `max` bytes; null se passar disso. */
async function readCapped(request: NextRequest, max: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

const discard = (status: number) => new NextResponse(null, { status });

export async function POST(request: NextRequest) {
  if (!allow(clientIp(request))) return discard(429);

  // Content-Length mentiroso ou ausente (chunked) é coberto pelo readCapped.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return discard(413);
  const text = await readCapped(request, MAX_BODY_BYTES);
  if (text === null) return discard(413);

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return discard(400);
  }

  for (const v of summarize(body)) {
    console.warn(
      `[csp] ${v.directive} bloqueou ${v.blocked || "(desconhecido)"} em ${v.page || "?"}` +
        (v.sample ? ` — "${v.sample}"` : ""),
    );
  }
  return discard(204);
}
