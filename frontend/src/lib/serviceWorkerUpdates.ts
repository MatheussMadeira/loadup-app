/**
 * Fluxo de atualização do service worker (I21), separado do React para dar
 * para testar.
 *
 * - Worker novo instalado enquanto outro controla a página: onUpdateReady,
 *   com uma função que manda SKIP_WAITING para ele.
 * - controllerchange depois disso: recarrega uma vez.
 * - Primeira instalação (a página não tinha controller): não recarrega.
 */

interface UpdateOptions {
  container: ServiceWorkerContainer;
  scriptUrl: string;
  onUpdateReady: (apply: () => void) => void;
  reload: () => void;
}

export function watchServiceWorkerUpdates({
  container,
  scriptUrl,
  onUpdateReady,
  reload,
}: UpdateOptions): () => void {
  const hadController = Boolean(container.controller);
  let reloading = false;
  let disposed = false;

  const onControllerChange = () => {
    if (!hadController || reloading || disposed) return;
    reloading = true;
    reload();
  };
  container.addEventListener("controllerchange", onControllerChange);

  const offer = (worker: ServiceWorker) => {
    if (disposed) return;
    onUpdateReady(() => worker.postMessage({ type: "SKIP_WAITING" }));
  };

  container
    .register(scriptUrl, {
      scope: "/",
      // Sem isso o proprio sw.js pode ser servido do cache HTTP e o app
      // ficar preso numa versao antiga do worker depois de um deploy.
      updateViaCache: "none",
    })
    .then((registration) => {
      // Já havia um esperando (instalado numa visita anterior).
      if (registration.waiting && container.controller) offer(registration.waiting);

      registration.addEventListener("updatefound", () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener("statechange", () => {
          if (installing.state === "installed" && container.controller) offer(installing);
        });
      });
    })
    .catch((err) => {
      console.warn("Service worker registration failed:", err);
    });

  return () => {
    disposed = true;
    container.removeEventListener("controllerchange", onControllerChange);
  };
}
