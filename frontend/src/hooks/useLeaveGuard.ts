"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { leavingHref } from "@/lib/leaveGuard";

/**
 * Aviso de alterações não salvas. Com `active`:
 * - recarregar ou fechar a aba: o aviso do navegador;
 * - toque num link do app (barra inferior etc.): segura e pede a decisão;
 * - voltar do navegador/Android: uma entrada extra no histórico segura o
 *   primeiro "voltar" e pede a decisão;
 * - saídas da própria tela (botão voltar, abrir um treino) passam por
 *   `requestLeave(go)`.
 * `pending` não nulo = mostrar a pergunta; `leave()` segue, `stay()` fica.
 */
export function useLeaveGuard(active: boolean) {
  const router = useRouter();
  const [pending, setPending] = useState<(() => void) | null>(null);
  const activeRef = useRef(active);
  const guardPushed = useRef(false);
  activeRef.current = active;

  // Fechar/recarregar a aba.
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [active]);

  // Links do app (captura antes do next/link).
  useEffect(() => {
    if (!active) return;
    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      const href = leavingHref(anchor, e, window.location);
      if (!href) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(() => () => router.push(href));
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [active, router]);

  // Voltar do navegador: entrada extra com o mesmo estado (o roteador do Next continua reconhecendo).
  useEffect(() => {
    if (active && !guardPushed.current) {
      window.history.pushState(window.history.state, "", window.location.href);
      guardPushed.current = true;
    }
    if (!active && guardPushed.current) {
      guardPushed.current = false;
      window.history.back();
    }
  }, [active]);

  useEffect(() => {
    const onPopState = () => {
      if (!activeRef.current || !guardPushed.current) return;
      // O "voltar" consumiu a entrada extra: repõe e pergunta.
      window.history.pushState(window.history.state, "", window.location.href);
      // leave() tira a entrada extra; este passo volta mais um, para onde o usuário ia.
      setPending(() => () => window.history.back());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  /** Saída pela própria tela: segue direto se não há alterações; senão pergunta. */
  const requestLeave = useCallback((go: () => void) => {
    if (!activeRef.current) {
      go();
      return;
    }
    setPending(() => go);
  }, []);

  /** Segue para onde ia (depois de salvar ou descartar). Tira a entrada extra antes. */
  const leave = useCallback(() => {
    const go = pending;
    setPending(null);
    if (!go) return;
    if (guardPushed.current) {
      guardPushed.current = false;
      // Sai da entrada extra e só então navega, para o "voltar" seguinte não parar nela.
      const after = () => {
        window.removeEventListener("popstate", after);
        go();
      };
      window.addEventListener("popstate", after);
      window.history.back();
      return;
    }
    go();
  }, [pending]);

  const stay = useCallback(() => setPending(null), []);

  return { pending: pending !== null, requestLeave, leave, stay };
}
