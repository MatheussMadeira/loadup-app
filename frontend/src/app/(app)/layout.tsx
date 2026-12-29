"use client";

import { useIsRestoring } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import styled from "styled-components";

import BottomNavBar from "@/components/BottomNavBar";
import WorkoutFloatingButton from "@/components/WorkoutFloatingButton";
import PunchupFloatingButton from "@/components/punchup/PunchupFloatingButton";
import { PageMotion } from "@/components/motion/PageMotion";
import { MotionConfig } from "motion/react";
import { RestAlertsProvider } from "@/app/(app)/train/context/RestAlertsContext";
import { RestTimerProvider } from "@/context/RestTimerContext";
import { OfflineSyncProvider, useOfflineSyncState } from "@/context/OfflineSyncContext";
import { SyncStatus } from "@/components/ui";
import { tokenStorage } from "@/lib/tokenStorage";
import { toast, Toaster } from "sonner";

import { setWakeUpNotifier } from "@/lib/apiClient";
import { useTheme } from "@/styles/ThemeProvider";
import { isWorkoutMode, moduleOf } from "@/lib/navigation";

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

  // PunchUp: troca o destaque (limão → carmim) no <html>, com a transição de
  // 280 ms das variáveis registradas em tokens-punchup.css, ao entrar e ao sair.
  useEffect(() => {
    document.documentElement.dataset.module = moduleOf(pathname);
  }, [pathname]);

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
    <MotionConfig reducedMotion="user">
    <OfflineSyncProvider>
    <RestAlertsProvider>
      <RestTimerProvider>
        <StyledWrapper>
          <StyledContent id="app-scroll" ref={scrollRef} $workout={isWorkoutMode(pathname)}>
            <PageMotion>{children}</PageMotion>
          </StyledContent>
          <OfflineSyncBadge hidden={pathname.startsWith("/train")} />
          <WorkoutFloatingButton />
          <PunchupFloatingButton />
          <BottomNavBar />
          {/* No PWA a tela começa por baixo da barra de status do iPhone: o
              aviso desce a área segura (no navegador ela é 0). */}
          <Toaster
            position="top-center"
            offset={{ top: "calc(var(--safe-top) + 16px)" }}
            mobileOffset={{ top: "calc(var(--safe-top) + 10px)" }}
            toastOptions={{
              style: {
                background: "var(--lu-surface-2)",
                color: "var(--lu-text)",
                border: "1px solid var(--lu-line)",
                borderRadius: "14px",
                fontFamily: "var(--lu-font-body)",
                fontSize: "14px",
              },
            }}
          />
        </StyledWrapper>
      </RestTimerProvider>
    </RestAlertsProvider>
    </OfflineSyncProvider>
    </MotionConfig>
  );
}

/**
 * Fila offline fora do treino: a mesma pílula da Execução, só enquanto há
 * pendência (no treino ela já fica no topo da tela).
 */
function OfflineSyncBadge({ hidden }: { hidden: boolean }) {
  const { records, completing } = useOfflineSyncState();
  if (hidden || (records === 0 && !completing)) return null;
  return (
    <StyledSyncBadge>
      <SyncStatus />
    </StyledSyncBadge>
  );
}

const StyledSyncBadge = styled.div`
  position: fixed;
  top: calc(var(--safe-top) + 6px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 50;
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

const StyledContent = styled.div<{ $workout: boolean }>`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
  scroll-behavior: smooth;
  padding-top: calc(var(--safe-top) + 10px);
  /* O conteúdo rola por baixo da barra flutuante (SPEC: ≥ 110 px); no modo
     treino a barra some e cada tela cuida do próprio rodapé. */
  padding-bottom: ${({ $workout }) => ($workout ? "0px" : "calc(var(--bottom-nav-height) + 20px)")};
`;
