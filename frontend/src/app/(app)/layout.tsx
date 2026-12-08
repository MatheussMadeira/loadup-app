"use client";

import { useIsRestoring } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import styled from "styled-components";

import BottomNavBar from "@/components/BottomNavBar";
import RestTimerWidget from "@/components/RestTimerWidget";
import WorkoutTimerWidget from "@/components/WorkoutTimerWidget";
import { RestAlertsProvider } from "@/app/(app)/train/context/RestAlertsContext";
import { RestTimerProvider } from "@/context/RestTimerContext";
import { useOfflineSync } from "@/hooks/useOfflineSync";
import { tokenStorage } from "@/lib/tokenStorage";
import { toast, Toaster } from "sonner";

import { setWakeUpNotifier } from "@/lib/apiClient";
import { useTheme } from "@/styles/ThemeProvider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  // Enquanto o cache do IndexedDB não volta, as queries parecem vazias: sem
  // rede, a Home mostrava "sem dados" e o treino podia mandar de volta para a
  // Home antes de o cache chegar. Ler o disco leva milissegundos.
  const isRestoring = useIsRestoring();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { syncWithProfile } = useTheme();

  useEffect(() => {
    setMounted(true);
    if (!tokenStorage.get()) {
      router.replace("/login");
      return;
    }
    // Aparência salva no perfil (troca feita em outro aparelho, ou escolha
    // feita aqui sem rede que ainda não subiu).
    syncWithProfile();
  }, [router, syncWithProfile]);

  // Aviso enquanto o servidor acorda (Render free) e a requisição é repetida.
  useEffect(() => {
    let active = 0;
    setWakeUpNotifier({
      start() {
        active += 1;
        if (active === 1) toast.loading("Acordando o servidor…", { id: "server-waking" });
      },
      end() {
        active = Math.max(0, active - 1);
        if (active === 0) toast.dismiss("server-waking");
      },
    });
    return () => {
      setWakeUpNotifier(null);
      toast.dismiss("server-waking");
    };
  }, []);

  // O container de rolagem vive no layout e sobrevive a navegacao, entao ele
  // manteria o scroll da tela anterior ao trocar de rota (o browser so faz
  // esse reset sozinho quando quem rola e o documento).
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname]);

  if (!mounted || !tokenStorage.get() || isRestoring) {
    return null;
  }

  return (
    <RestAlertsProvider>
      <RestTimerProvider>
        <StyledWrapper>
          <StyledContent id="app-scroll" ref={scrollRef}>
            {children}
          </StyledContent>
          <OfflineSyncBadge />
          <RestTimerWidget />
          <WorkoutTimerWidget />
          <BottomNavBar />
          <Toaster
            position="top-center"
            toastOptions={{
              style: {
                background: "#1E293B",
                color: "#F8FAFC",
                border: "1px solid rgba(255,255,255,0.08)",
                fontFamily: "var(--font-inter)",
                fontSize: "14px",
              },
            }}
          />
        </StyledWrapper>
      </RestTimerProvider>
    </RestAlertsProvider>
  );
}

/** Envia a fila offline de séries e mostra quantas ainda faltam (C4). */
function OfflineSyncBadge() {
  const { records, completing } = useOfflineSync();
  if (records === 0 && !completing) return null;
  const parts = [];
  if (records > 0) {
    parts.push(records === 1 ? "1 série aguardando envio" : `${records} séries aguardando envio`);
  }
  if (completing) parts.push("treino será concluído quando a conexão voltar");
  return (
    <StyledSyncBadge role="status" aria-live="polite">
      {parts.join(" · ")}
    </StyledSyncBadge>
  );
}

const StyledSyncBadge = styled.div`
  position: fixed;
  top: calc(var(--safe-top) + 6px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 50;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.15);
  border: 1px solid rgba(245, 158, 11, 0.35);
  color: #fbbf24;
  font-family: var(--font-inter), sans-serif;
  font-size: 12px;
  font-weight: 500;
  pointer-events: none;
  white-space: nowrap;
`;

// App shell: a altura e travada no viewport e o unico elemento que rola e o
// StyledContent. Isso e o que impede o documento de rolar no iOS — que era a
// origem do bottom nav "descolando" da base da tela.
const StyledWrapper = styled.div`
  height: 100%;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const StyledContent = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
  scroll-behavior: smooth;
  padding-top: calc(var(--safe-top) + 10px);
  /* Espaco pro conteudo rolar por baixo da barra inferior sem ficar coberto. */
  padding-bottom: var(--bottom-nav-height);
`;
