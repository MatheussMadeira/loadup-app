"use client";

import { createContext, useContext } from "react";

import { OfflineSync, useOfflineSync } from "@/hooks/useOfflineSync";

const OfflineSyncContext = createContext<OfflineSync | null>(null);

/** Uma única fila de envio para o app inteiro; as telas só leem o estado. */
export function OfflineSyncProvider({ children }: { children: React.ReactNode }) {
  const sync = useOfflineSync();
  return <OfflineSyncContext.Provider value={sync}>{children}</OfflineSyncContext.Provider>;
}

const IDLE: OfflineSync = {
  records: 0,
  completing: false,
  syncing: false,
  online: true,
  failed: false,
  retry: () => {},
};

export function useOfflineSyncState(): OfflineSync {
  return useContext(OfflineSyncContext) ?? IDLE;
}
