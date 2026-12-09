"use client";

import { useState } from "react";

import { NotificationsModal } from "@/components/NotificationsModal";
import { Screen, Skeleton } from "@/components/ui";
import { strings } from "@/constants/strings";
import { useProgram } from "@/hooks/useProgram";
import { authService } from "@/services/authService";

import HomeHeader from "./components/HomeHeader";
import ProgramHome from "./components/ProgramHome";
import SheetHome from "./components/SheetHome";

/**
 * Início (Home.dc.html). Modo programa: ciclo, próximo da fila, semana e
 * fila, última sessão. Sem o programa: o dia da ficha semanal.
 */
export default function HomePage() {
  const program = useProgram();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const userName = authService.getName() || strings.common.defaultUserName;

  return (
    <Screen className="lu-stagger">
      <HomeHeader userName={userName} onBellClick={() => setNotificationsOpen(true)} />
      {program.isLoading && !program.data ? (
        <Skeleton $h={340} />
      ) : program.data?.active ? (
        <ProgramHome />
      ) : (
        <SheetHome />
      )}
      <NotificationsModal isOpen={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
    </Screen>
  );
}
