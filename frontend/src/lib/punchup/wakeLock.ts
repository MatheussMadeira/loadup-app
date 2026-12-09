/**
 * Tela acesa durante o treino (Wake Lock API). O navegador solta a trava
 * quando o app sai de cena; ao voltar, pede de novo.
 */

interface Sentinel {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: "release", fn: () => void): void;
}
interface WakeLockApi {
  request(type: "screen"): Promise<Sentinel>;
}

export interface ScreenWakeLock {
  /** true enquanto a tela está travada acesa. */
  active(): boolean;
  supported(): boolean;
  acquire(): Promise<boolean>;
  release(): Promise<void>;
  /** Pede de novo quando o app volta (visibilitychange); devolve a função de limpar. */
  keepOnVisible(onChange?: (active: boolean) => void): () => void;
}

export function createWakeLock(
  api: WakeLockApi | null = typeof navigator !== "undefined" && "wakeLock" in navigator
    ? (navigator as unknown as { wakeLock: WakeLockApi }).wakeLock
    : null,
  doc: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener"> | null = typeof document !== "undefined" ? document : null,
): ScreenWakeLock {
  let sentinel: Sentinel | null = null;
  let wanted = false;
  let notify: ((active: boolean) => void) | undefined;

  async function acquire() {
    wanted = true;
    if (!api) return false;
    if (sentinel && !sentinel.released) return true;
    try {
      sentinel = await api.request("screen");
      sentinel.addEventListener("release", () => notify?.(false));
      notify?.(true);
      return true;
    } catch {
      sentinel = null;
      notify?.(false);
      return false;
    }
  }

  return {
    active: () => !!sentinel && !sentinel.released,
    supported: () => !!api,
    acquire,
    async release() {
      wanted = false;
      const s = sentinel;
      sentinel = null;
      await s?.release().catch(() => undefined);
      notify?.(false);
    },
    keepOnVisible(onChange) {
      notify = onChange;
      if (!doc) return () => undefined;
      const handler = () => {
        if (doc.visibilityState === "visible" && wanted) void acquire();
      };
      doc.addEventListener("visibilitychange", handler);
      return () => {
        doc.removeEventListener("visibilitychange", handler);
        notify = undefined;
      };
    },
  };
}
