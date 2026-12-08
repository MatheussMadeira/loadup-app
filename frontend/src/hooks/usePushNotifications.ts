import { useEffect, useSyncExternalStore } from "react";

import {
  ensurePushSubscription,
  getPushSubscription,
  onPushSubscriptionChange,
} from "@/lib/pushSubscription";

/**
 * Subscription de push para o alerta de fim de descanso.
 *
 * Na montagem só assina se a permissão já foi concedida antes; o pedido de
 * permissão (e a primeira assinatura) acontece em unlockAlerts, dentro de um
 * gesto do usuário (I11). O valor é compartilhado: quando unlockAlerts
 * assina, quem usa este hook recebe a subscription sem recarregar.
 */
export function usePushNotifications() {
  const subscription = useSyncExternalStore(
    onPushSubscriptionChange,
    getPushSubscription,
    () => null,
  );

  useEffect(() => {
    void ensurePushSubscription();
  }, []);

  return subscription;
}
