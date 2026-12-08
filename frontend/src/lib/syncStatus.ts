import type { OfflineSyncState } from "@/hooks/useOfflineSync";

export type SyncStatusKind = "saved" | "offline" | "syncing" | "failed";

export interface SyncStatusView {
  kind: SyncStatusKind;
  label: string;
}

const series = (n: number) => (n === 1 ? "1 série" : `${n} séries`);

/** Texto da pílula de sincronização (SPEC: sempre visível na Execução). */
export function syncStatusOf(state: OfflineSyncState): SyncStatusView {
  const pending = state.records + (state.completing ? 1 : 0);
  if (pending === 0) return { kind: "saved", label: "Salvo" };
  const what = state.records > 0 ? series(state.records) : "conclusão";
  if (!state.online) return { kind: "offline", label: `Sem internet · ${what} na fila` };
  if (state.syncing) {
    return { kind: "syncing", label: state.records > 0 ? `Sincronizando ${what}` : "Sincronizando" };
  }
  if (state.failed) return { kind: "failed", label: "Falhou · toque para tentar de novo" };
  return { kind: "syncing", label: `${what[0].toUpperCase()}${what.slice(1)} na fila` };
}
