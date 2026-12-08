import { NextRequest, NextResponse } from "next/server";

import { summarize } from "@/lib/cspReport";

/**
 * Recebe as violações de CSP (M2) e grava um resumo no log da Vercel.
 * Aceita os dois formatos: application/csp-report (report-uri) e
 * application/reports+json (report-to). Não guarda nada; só loga.
 */
const MAX_BODY_BYTES = 16 * 1024;

export async function POST(request: NextRequest) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });

  const text = (await request.text()).slice(0, MAX_BODY_BYTES);
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  for (const v of summarize(body)) {
    console.warn(
      `[csp] ${v.directive} bloqueou ${v.blocked || "(desconhecido)"} em ${v.page || "?"}` +
        (v.sample ? ` — "${v.sample}"` : ""),
    );
  }
  return new NextResponse(null, { status: 204 });
}
