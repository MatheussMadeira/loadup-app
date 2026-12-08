/**
 * Assinatura de push compartilhada (I11).
 *
 * Antes o hook assinava uma vez só, na montagem, e pedia permissão fora de um
 * gesto do usuário (o iOS ignora, o Chrome pode silenciar). Se a permissão
 * vinha depois, em unlockAlerts, não havia subscription até recarregar o app
 * e o primeiro treino ficava sem push. Agora quem tem a permissão chama
 * ensurePushSubscription (na montagem, se já concedida; em unlockAlerts,
 * logo depois do pedido) e todos os leitores recebem o mesmo valor.
 */

let current: PushSubscription | null = null;
let inFlight: Promise<PushSubscription | null> | null = null;
const listeners = new Set<() => void>();

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

export function getPushSubscription(): PushSubscription | null {
  return current;
}

export function onPushSubscriptionChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setCurrent(sub: PushSubscription | null) {
  current = sub;
  listeners.forEach((l) => l());
}

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/**
 * Garante uma subscription se a permissão já foi concedida. Nunca pede
 * permissão: isso é do unlockAlerts, dentro de um gesto do usuário.
 */
export function ensurePushSubscription(): Promise<PushSubscription | null> {
  if (current) return Promise.resolve(current);
  if (inFlight) return inFlight;
  if (!pushSupported() || Notification.permission !== "granted") return Promise.resolve(null);
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!vapidKey) return Promise.resolve(null);

  inFlight = (async () => {
    try {
      // O registro do worker é do useServiceWorker; aqui só esperamos ele ativo.
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
        }));
      setCurrent(sub);
      return sub;
    } catch (err) {
      console.warn("Push setup failed:", err);
      return null;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** Testes. */
export function resetPushSubscriptionForTests() {
  current = null;
  inFlight = null;
  listeners.clear();
}
