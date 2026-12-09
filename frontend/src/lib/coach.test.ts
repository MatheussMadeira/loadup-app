import { describe, expect, it } from "vitest";

import type { CoachEvent } from "@/types/coach";

import { boldSegments, createSseParser, paragraphs, profileCoachValue, quickSuggestions, swapCardLabel, usageHeader } from "./coach";

describe("Coach", () => {
  it("lê o stream mesmo com linhas partidas entre pedaços", () => {
    const events: CoachEvent[] = [];
    const parser = createSseParser((e) => events.push(e));
    parser.feed('data: {"type":"meta","usedToday":1,"dailyLimit":20}\n\ndata: {"type":"del');
    parser.feed('ta","text":"Pode"}\r\n\r\n: comentário\n');
    parser.feed('data: {"type":"done","messageId":"m1"}');
    parser.end();
    expect(events).toEqual([
      { type: "meta", usedToday: 1, dailyLimit: 20 },
      { type: "delta", text: "Pode" },
      { type: "done", messageId: "m1" },
    ]);
  });

  it("ignora linha inválida sem parar o resto", () => {
    const events: CoachEvent[] = [];
    const parser = createSseParser((e) => events.push(e));
    parser.feed('data: {quebrado\ndata: {"type":"delta","text":"ok"}\n');
    expect(events).toEqual([{ type: "delta", text: "ok" }]);
  });

  it("parágrafos com o aviso de dor marcado", () => {
    expect(paragraphs("Pode trocar.\n\nAtenção: se for dor no joelho, pare e procure um profissional.\n\n\n")).toEqual([
      { text: "Pode trocar.", warn: false },
      { text: "Atenção: se for dor no joelho, pare e procure um profissional.", warn: true },
    ]);
    expect(paragraphs("")).toEqual([]);
  });

  it("negrito simples", () => {
    expect(boldSegments("Faça **leg press 3×8**, RIR 2.")).toEqual([
      { text: "Faça ", bold: false },
      { text: "leg press 3×8", bold: true },
      { text: ", RIR 2.", bold: false },
    ]);
    expect(boldSegments("sem negrito")).toEqual([{ text: "sem negrito", bold: false }]);
  });

  it("uso do dia no cabeçalho e no Perfil", () => {
    const status = { configured: true, provider: "groq", model: "m", dailyLimit: 20, usedToday: 12, remaining: 8 };
    expect(usageHeader(status)).toBe("12/20 HOJE");
    expect(usageHeader(null)).toBeNull();
    expect(profileCoachValue(status, false)).toBe("12/20 hoje");
    expect(profileCoachValue({ ...status, configured: false }, false)).toBe("não configurado");
    expect(profileCoachValue(undefined, true)).toBe("…");
    expect(profileCoachValue(undefined, false)).toBe("indisponível");
  });

  it("sugestões com o exercício da tela", () => {
    expect(quickSuggestions("Afundo búlgaro")).toEqual(["Quanto de carga hoje?", "Trocar afundo búlgaro", "Boxe me cansou", "Estou com dor"]);
    expect(quickSuggestions()).toEqual(["Quanto de carga hoje?", "Boxe me cansou", "Estou com dor"]);
  });
});

describe("Cartão de troca", () => {
  it("o título nomeia o treino e não fala em hoje (a troca é permanente)", () => {
    expect(swapCardLabel("Treino A")).toBe("ALTERAR O TREINO A?");
    expect(swapCardLabel("B")).toBe("ALTERAR O TREINO B?");
    expect(swapCardLabel(undefined)).toBe("ALTERAR ESTE TREINO?");
    expect(swapCardLabel("  ")).toBe("ALTERAR ESTE TREINO?");
  });
});
