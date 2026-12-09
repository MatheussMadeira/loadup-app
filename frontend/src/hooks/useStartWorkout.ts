"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ApiError } from "@/lib/authSession";
import { startDecision } from "@/lib/workoutInProgress";
import type { ProgramNext, ProgramOption } from "@/types";

import { useStartProgramSession } from "./useProgram";
import { useWorkoutInProgress } from "./useWorkoutInProgress";

/** Mensagem para a recusa do início, escolhida pelo code da API. */
export function startErrorMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : undefined;
  switch (code) {
    case "ALREADY_TRAINED_TODAY":
      return "Você já concluiu um treino hoje. O próximo fica para amanhã.";
    case "SESSION_IN_PROGRESS":
      return "Já há um treino com séries hoje. Conclua ou apague as séries antes de trocar.";
    case "PROGRAM_NOT_ACTIVE":
      return "O modo programa está desligado.";
    case "WORKOUT_NOT_IN_PROGRAM":
      return "Esse treino não está mais no programa.";
    default:
      return error instanceof Error && error.message ? error.message : "Não foi possível iniciar o treino.";
  }
}

/**
 * Começa um treino do programa (Início e Fila): grava o início pela fila
 * offline e abre a Execução. Sem rede, o treino começa no aparelho.
 */
export function useStartWorkout() {
  const router = useRouter();
  const start = useStartProgramSession();
  const { session: running } = useWorkoutInProgress();

  const startWorkout = (option: Pick<ProgramOption, "workoutId" | "name">, next?: ProgramNext) => {
    // Treino em andamento hoje: o mesmo continua; outro espera a conclusão.
    const decision = startDecision(running, option.workoutId);
    if (decision === "continue") {
      router.push("/train");
      return;
    }
    if (decision === "blocked") {
      toast.error("Já há um treino em andamento hoje. Continue ou conclua esse antes de começar outro.");
      return;
    }
    start.mutate(
      { option, next },
      {
        onSuccess: (outcome) => {
          if (outcome.kind === "queued") {
            toast.info("Sem conexão: o treino começou no aparelho e será enviado quando o sinal voltar.", {
              id: "start-queued",
              duration: 6000,
            });
          }
          router.push("/train");
        },
        onError: (error) => toast.error(startErrorMessage(error)),
      },
    );
  };

  return { startWorkout, isPending: start.isPending, running };
}
