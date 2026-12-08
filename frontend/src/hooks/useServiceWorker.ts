"use client";

import { useEffect } from "react";
import { toast } from "sonner";

import { watchServiceWorkerUpdates } from "@/lib/serviceWorkerUpdates";

/**
 * Registra o service worker do app.
 *
 * Isso vive separado de usePushNotifications de proposito. Antes o registro
 * acontecia dentro do fluxo de push, atras de dois portoes:
 *
 *   if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
 *
 * `PushManager` so existe no iOS quando o app ja esta instalado na tela de
 * inicio (16.4+), e o hook so era montado dentro do layout autenticado. Ou
 * seja: no Safari comum, na tela de login, e em qualquer browser sem Push API,
 * o service worker simplesmente nunca era registrado — o que tornaria offline
 * impossivel de implementar depois, independente do resto.
 *
 * Agora o registro depende so de o browser suportar service worker, e roda na
 * raiz da arvore (Providers), valendo pra todas as rotas. Push continua sendo
 * um consumidor opcional desse registro.
 *
 * I21: o worker guarda o app para abrir offline. A URL leva a versão do
 * build, então cada deploy instala um worker novo, que espera o usuário
 * tocar em "Atualizar" (ninguém fica preso numa versão antiga, e ninguém
 * leva um reload no meio de uma série).
 */
export function useServiceWorker() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    const version = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
    return watchServiceWorkerUpdates({
      container: navigator.serviceWorker,
      scriptUrl: `/sw.js?v=${encodeURIComponent(version)}`,
      onUpdateReady: (apply) => {
        toast("Nova versão disponível", {
          id: "sw-update",
          duration: Infinity,
          action: { label: "Atualizar", onClick: apply },
        });
      },
      reload: () => window.location.reload(),
    });
  }, []);
}

export default useServiceWorker;
