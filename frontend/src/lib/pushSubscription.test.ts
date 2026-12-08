import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ensurePushSubscription,
  getPushSubscription,
  onPushSubscriptionChange,
  resetPushSubscriptionForTests,
} from "./pushSubscription";

/** I11: subscription compartilhada, sem pedir permissão fora de um gesto. */
describe("pushSubscription", () => {
  const fakeSub = { endpoint: "https://fcm.googleapis.com/fcm/send/x" } as PushSubscription;
  let permission: NotificationPermission;
  let requestPermission: ReturnType<typeof vi.fn>;
  let subscribe: ReturnType<typeof vi.fn>;
  let getSubscription: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetPushSubscriptionForTests();
    permission = "default";
    requestPermission = vi.fn(async () => "granted");
    subscribe = vi.fn(async () => fakeSub);
    getSubscription = vi.fn(async () => null);
    vi.stubGlobal("Notification", {
      get permission() {
        return permission;
      },
      requestPermission,
    });
    vi.stubGlobal("PushManager", function PushManager() {});
    vi.stubGlobal("navigator", {
      serviceWorker: { ready: Promise.resolve({ pushManager: { subscribe, getSubscription } }) },
    });
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sem permissão concedida: não assina e nunca pede permissão", async () => {
    expect(await ensurePushSubscription()).toBeNull();
    expect(requestPermission).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("permissão concedida depois: a próxima chamada assina e avisa quem escuta", async () => {
    const listener = vi.fn();
    onPushSubscriptionChange(listener);
    expect(await ensurePushSubscription()).toBeNull();

    permission = "granted"; // unlockAlerts, dentro do gesto
    expect(await ensurePushSubscription()).toBe(fakeSub);

    expect(getPushSubscription()).toBe(fakeSub);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("reaproveita a subscription existente e não assina duas vezes em paralelo", async () => {
    permission = "granted";
    getSubscription.mockResolvedValue(fakeSub);

    const [a, b] = await Promise.all([ensurePushSubscription(), ensurePushSubscription()]);

    expect(a).toBe(fakeSub);
    expect(b).toBe(fakeSub);
    expect(getSubscription).toHaveBeenCalledTimes(1);
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("falha no subscribe não derruba nada", async () => {
    permission = "granted";
    subscribe.mockRejectedValue(new Error("denied"));
    vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(await ensurePushSubscription()).toBeNull();
    expect(getPushSubscription()).toBeNull();
  });
});
