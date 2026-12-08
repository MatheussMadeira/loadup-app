import { describe, expect, it } from "vitest";

import { syncStatusOf } from "./syncStatus";

const base = { records: 0, completing: false, syncing: false, online: true, failed: false };

describe("syncStatusOf", () => {
  it("nada pendente: Salvo", () => {
    expect(syncStatusOf(base)).toEqual({ kind: "saved", label: "Salvo" });
    expect(syncStatusOf({ ...base, online: false })).toEqual({ kind: "saved", label: "Salvo" });
  });
  it("sem rede mostra quantas séries estão na fila", () => {
    expect(syncStatusOf({ ...base, records: 3, online: false })).toEqual({
      kind: "offline",
      label: "Sem internet · 3 séries na fila",
    });
    expect(syncStatusOf({ ...base, records: 1, online: false }).label).toBe("Sem internet · 1 série na fila");
  });
  it("enviando", () => {
    expect(syncStatusOf({ ...base, records: 2, syncing: true })).toEqual({
      kind: "syncing",
      label: "Sincronizando 2 séries",
    });
  });
  it("falha com rede oferece tentar de novo", () => {
    expect(syncStatusOf({ ...base, records: 2, failed: true })).toEqual({
      kind: "failed",
      label: "Falhou · toque para tentar de novo",
    });
  });
  it("só a conclusão pendente", () => {
    expect(syncStatusOf({ ...base, completing: true, online: false }).label).toBe(
      "Sem internet · conclusão na fila",
    );
  });
});
