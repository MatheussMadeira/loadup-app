"use client";

import { isWorkSet } from "@/lib/seriesTypes";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronsRight, Edit3, LogOut, MinusCircle, Pause, SkipForward } from "lucide-react";

import { toast } from "sonner";

import { COMPLETE_REJECTED_TOAST_ID } from "@/hooks/useOfflineSync";
import { bestEffort } from "@/lib/bestEffort";
import { chartLastWeight } from "@/lib/chartLastWeight";
import { isLocalSessionId } from "@/lib/localSession";
import { executionOrder, nextStepIndex } from "@/lib/program";
import { SessionHasRejectedRecordsError } from "@/lib/recordQueue";
import { notificationService } from "@/services/notificationService";
import { programService } from "@/services/programService";

import { strings } from "@/constants/strings";
import {
  useCompleteSession,
  useCreateSession,
  usePauseSession,
  useStartSession,
  useTodaySession,
} from "@/hooks/useSession";
import { CoachSheet } from "@/components/coach/CoachSheet";
import {
  ActionList,
  Button,
  DisplayTitle,
  Eyebrow,
  GlassSheet,
  IconButton,
  SeriesChip,
  SetRow,
  Skeleton,
  SyncStatus,
} from "@/components/ui";
import { useProgressionChart } from "@/hooks/useProgression";
import {
  exerciseProgress,
  lastTimeLine,
  seriesChipText,
  setRows,
  targetLine,
} from "@/lib/execution";
import {
  DayOfWeek,
  Exercise,
  PlateauAlert,
  RepRangeAlert,
  Series,
  SeriesType,
  TrainingDay,
} from "@/types";
import { trainingSheetService } from "@/services/trainingSheetService";
import { actionAlert as actionPlateauAlert } from "@/services/plateauService";
import { NextExercisePreview, useRestTimer } from "@/context/RestTimerContext";
import { useDelayedFlag } from "@/hooks/useDelayedFlag";
import { usePlateauExerciseSet } from "@/hooks/usePlateauExerciseSet";
import { resolveDisplayValue } from "@/lib/resolveDisplayValue";
import PlateauAlertSheet from "../PlateauAlertSheet";
import RepRangeAlertSheet from "../RepRangeAlertSheet";

import { DAY_FULL, findLastSameTypeRecord, todayIso } from "../../utils";
import { SERIES_LABEL } from "@/lib/seriesTypes";
import RestTimerOverlay from "../RestTimerButton";
import SeriesInputRow, { SeriesInputRowHandle } from "../SeriesInputRow";
import SessionEditDrawer from "../SessionEditDrawer";

import {
  StyledBottomBar,
  StyledSkipButton,
  StyledSkipRow,
  StyledDoneBanner,
  StyledExerciseBlock,
  StyledExerciseTitleRow,
  StyledHeaderRow,
  StyledHeaderTitle,
  StyledLastTime,
  StyledNewWeight,
  StyledPage,
  StyledProgressBar,
  StyledProgressSegment,
  StyledSetList,
  StyledStagnant,
  StyledTarget,
} from "./styles";

interface SessionViewProps {
  dayOfWeek: DayOfWeek;
  sheetDay: TrainingDay | undefined;
  onBack: () => void;
  /**
   * Modo programa: o treino vem do programa (sheetDay montado a partir dele),
   * as sugestões de peso vão para o treino e as três notas são pedidas ao
   * concluir.
   */
  program?: { workoutId: string; title: string; boxingToday?: boolean };
}

const SERIES_TYPE_LABEL = Object.fromEntries(
  Object.entries(SERIES_LABEL).map(([k, v]) => [k, v.toUpperCase()]),
) as Record<SeriesType, string>;

// Teto de espera pelo resultado do registro de série antes de desistir de
// aguardar um eventual alerta de platô e seguir o fluxo normal — protege
// contra rede ruim travando o avanço indefinidamente.
function waitFor(ms: number): Promise<null> {
  return new Promise((resolve) => setTimeout(() => resolve(null), ms));
}

const SUGGESTED_WEIGHT_NOT_SAVED =
  "Não deu para salvar o novo peso sugerido agora (sem conexão?). O treino segue normalmente.";

export default function SessionView({
  dayOfWeek,
  sheetDay,
  onBack,
  program,
}: SessionViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useTodaySession();
  const stagnantExercises = usePlateauExerciseSet();
  const createSession = useCreateSession();
  const [createAttempted, setCreateAttempted] = useState(false);
  const {
    isActive: contextIsActive,
    nextExercise: contextNextExercise,
    startRestTimer,
    setNextExercise: setContextNextExercise,
    stopRestTimer,
  } = useRestTimer();

  // Posição na ordem de execução (série por série; num circuito, volta por volta).
  const [stepIndex, setStepIndex] = useState(0);
  const [showEditDrawer, setShowEditDrawer] = useState(false);
  const [showRestTimer, setShowRestTimer] = useState(false);
  const [restDuration, setRestDuration] = useState(0);
  // Cobre a janela entre "concluir serie" e a tela de descanso ficar pronta:
  // gravar o registro e resolver o peso sugerido sao duas idas a rede.
  const [isAdvancing, setIsAdvancing] = useState(false);
  /** Exercícios pulados inteiros nesta sessão (índices na lista do treino). */
  const skippedExercisesRef = useRef<Set<number>>(new Set());
  const [isNextPreviewLoading, setIsNextPreviewLoading] = useState(false);
  const [nextExercisePreview, setNextExercisePreview] =
    useState<NextExercisePreview | null>(null);
  // Peso já resolvido (mesma lógica do card de próximo exercício) para a
  // série que vai ficar ativa a seguir — evita que o input recalcule do zero
  // e possivelmente divirja do que o card acabou de mostrar durante o descanso.
  const [resolvedNextWeight, setResolvedNextWeight] = useState<number | null>(null);
  // Platô "capturado" ao registrar a série atual: trava o avanço pro
  // descanso até o usuário resolver (ajustar peso ou dispensar) — ver
  // handleSeriesConclude/handlePlateauResolve.
  const [pendingPlateauAlert, setPendingPlateauAlert] = useState<{
    alert: PlateauAlert;
    restTime: number;
    weight: number;
  } | null>(null);
  const [endOfSessionAlerts, setEndOfSessionAlerts] = useState<RepRangeAlert[]>([]);
  const [endOfSessionAlertTotal, setEndOfSessionAlertTotal] = useState(0);
  const [suggestedWeightAlert, setSuggestedWeightAlert] = useState<{
    exerciseId: string;
    seriesOrder: number;
    suggestedWeight: number;
  } | null>(null);

  // `isAdvancing` trava o botao imediatamente (guarda contra toque duplo);
  // o feedback visual so aparece se a espera passar de 150ms, senao o registro
  // otimistico resolve tao rapido que o spinner viraria um piscado.
  const showAdvancingFeedback = useDelayedFlag(isAdvancing);

  const seriesInputRef = useRef<SeriesInputRowHandle>(null);
  // Carga × reps sem carga anterior começa vazia: concluir só depois de preencher.
  const [seriesReady, setSeriesReady] = useState(true);
  const hasInitialized = useRef(false);

  useEffect(() => {
    // Modo programa: a sessão nasce no início do treino, nunca pela ficha.
    if (program) return;
    // Só sem nada em cache: um refetch que falhou por rede no meio do treino
    // também é isError, e aí a sessão já está na tela.
    if (session.isError && !session.data && !createAttempted) {
      setCreateAttempted(true);
      createSession.mutate(todayIso());
    }
  }, [session.isError, session.data, createAttempted, createSession, program]);

  const sessionData = session.data;
  const exercises = useMemo(
    () => sheetDay?.exercises ?? [],
    [sheetDay?.exercises],
  );
  const totalSeries = exercises.reduce((acc, ex) => acc + ex.series.length, 0);
  const steps = useMemo(() => executionOrder(exercises), [exercises]);
  const step = steps[stepIndex];
  const currentExerciseIndex = step?.exerciseIndex ?? 0;
  const currentSeriesIndex = step?.seriesIndex ?? 0;

  const loggedCount = useMemo(() => {
    if (!sessionData) return 0;
    return exercises.reduce(
      (acc, ex) =>
        acc +
        ex.series.filter((_, i) =>
          sessionData.records?.some(
            (s) => s.exerciseName === ex.name && s.seriesOrder === i + 1,
          ),
        ).length,
      0,
    );
  }, [sessionData, exercises]);

  const isReadOnly =
    sessionData?.status === "completed" || sessionData?.status === "skipped";
  useEffect(() => {
    if (
      !sessionData ||
      !exercises.length ||
      isReadOnly ||
      hasInitialized.current
    )
      return;

    hasInitialized.current = true;

    const firstPending = steps.findIndex(({ exerciseIndex, seriesIndex }) => {
      const exercise = exercises[exerciseIndex];
      return !sessionData.records?.some(
        (r) => r.exerciseName === exercise.name && r.seriesOrder === seriesIndex + 1,
      );
    });
    if (firstPending !== -1) setStepIndex(firstPending);
  }, [sessionData, exercises, steps, isReadOnly]);
  const completeSession = useCompleteSession(sessionData?._id ?? "");
  const startSession = useStartSession(sessionData?._id ?? "");
  const pauseSession = usePauseSession(sessionData?._id ?? "");
  const startSessionRef = useRef(startSession.mutate);
  startSessionRef.current = startSession.mutate;
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const acquireWakeLock = useCallback(async () => {
    if (!("wakeLock" in navigator)) return;
    try {
      wakeLockRef.current = await navigator.wakeLock.request("screen");
    } catch {}
  }, []);

  // A duração do treino conta do início até a conclusão (ou pausa manual via
  // botão) — não depende mais de aba/tela visível. Aqui só marcamos o início
  // (uma vez) e cuidamos do wake lock, que o SO libera sozinho em background
  // e precisa ser readquirido ao voltar.
  useEffect(() => {
    const sessionId = sessionData?._id;
    if (!sessionId || isReadOnly) return;

    // Sessão local (início ainda na fila): o cronômetro do servidor começa
    // quando ela ganhar o id real e este efeito rodar de novo.
    if (!isLocalSessionId(sessionId)) startSessionRef.current();
    void acquireWakeLock();

    const handleVisibility = () => {
      if (!document.hidden) {
        void acquireWakeLock();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      wakeLockRef.current?.release().then(() => {
        wakeLockRef.current = null;
      });
    };
  }, [sessionData?._id, isReadOnly, acquireWakeLock]);

  // Restaura o overlay de descanso se o contexto tem um timer ativo que não
  // foi iniciado por esta tela: o usuário voltou de outra tela (minimizou e
  // navegou de volta) ou o PWA foi descartado e o timer voltou do storage
  // (I9). Neste caso o contexto só fica ativo depois do primeiro render,
  // por isso o efeito acompanha contextIsActive em vez de rodar só no mount.
  const restCheckedRef = useRef(false);
  useEffect(() => {
    if (restCheckedRef.current || !contextIsActive) return;
    restCheckedRef.current = true;
    if (showRestTimer) return; // começou aqui mesmo
    if (contextNextExercise) setNextExercisePreview(contextNextExercise);
    setShowRestTimer(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextIsActive]);

  const isLoading =
    session.isLoading ||
    (session.isError && !session.data && !createAttempted) ||
    createSession.isPending;

  const currentExercise = exercises[currentExerciseIndex];
  const currentSeries = currentExercise?.series[currentSeriesIndex];
  const totalSeriesInExercise = currentExercise?.series.length ?? 0;

  // RIR alvo da semana (programa): o mais conservador da faixa.
  const weekRirTarget = sessionData?.program
    ? (sessionData.program.rirMax ?? sessionData.program.rirMin ?? null)
    : null;
  const [showMenu, setShowMenu] = useState(false);
  const [showCoach, setShowCoach] = useState(false);

  // "Última vez": a sessão anterior deste exercício (o gráfico pode já ter hoje).
  const chart = useProgressionChart(currentExercise?.name ?? "", currentSeries?.type);
  const lastTime = useMemo(() => {
    const today = sessionData?.date?.slice(0, 10);
    const points = chart.data?.chartData ?? [];
    const previous = [...points].reverse().find((p) => p.date.slice(0, 10) !== today);
    return lastTimeLine(previous ?? null, currentSeries?.suggestedWeight);
  }, [chart.data, sessionData?.date, currentSeries?.suggestedWeight]);

  const completedSeriesInExercise = useMemo(() => {
    if (!sessionData || !currentExercise) return 0;
    return currentExercise.series.filter((_, i) =>
      sessionData.records?.some(
        (r) =>
          r.exerciseName === currentExercise.name && r.seriesOrder === i + 1,
      ),
    ).length;
  }, [sessionData, currentExercise]);

  const isSeriesLogged = useMemo(() => {
    if (!sessionData || !currentExercise) return false;
    return sessionData.records?.some(
      (r) =>
        r.exerciseName === currentExercise.name &&
        r.seriesOrder === currentSeriesIndex + 1,
    );
  }, [sessionData, currentExercise, currentSeriesIndex]);

  // Só serve de fallback se for da MESMA série (type) — senão o peso/reps de
  // um aquecimento vaza pra prévia de uma série de trabalho, por exemplo.
  const previousSeriesRecord = useMemo(() => {
    if (!sessionData || !currentExercise || !currentSeries || currentSeriesIndex === 0) {
      return null;
    }
    return findLastSameTypeRecord(
      sessionData.records,
      currentExercise.name,
      currentSeries.type,
      currentSeriesIndex + 1,
    );
  }, [sessionData, currentExercise, currentSeries, currentSeriesIndex]);

  const previousSeriesWeight = previousSeriesRecord?.weight ?? null;
  const previousSeriesReps = previousSeriesRecord?.repsCompleted ?? null;
  const previousSeriesRestTime = previousSeriesRecord?.restTime ?? null;

  // A conclusão entra na fila offline depois das séries desta sessão (I13:
  // a última série chega ao servidor antes do session.completed). Sem rede,
  // fica guardada e o usuário segue para a tela de concluído.
  const handleConclude = useCallback(
    (force = false) => {
      // As notas (esforço, sono, boxe) são dadas na tela de concluído.
      completeSession.mutate(
        { status: "completed", force },
        {
          onSuccess: (outcome) => {
            if (outcome.kind === "queued") {
              toast.info(
                "Sem conexão: o treino será concluído quando a conexão voltar.",
                { id: "complete-queued", duration: 6000 },
              );
              router.push("/session/completed");
              return;
            }
            const data = outcome.data;
            if (data.repRangeAlerts?.length) {
              // Segura a navegação pra tela de concluído até esses alertas
              // serem resolvidos — ver TrainPage (view !== "session") e o
              // router.push no fim da fila em handleAlertConfirm/Dismiss.
              setEndOfSessionAlertTotal(data.repRangeAlerts.length);
              setEndOfSessionAlerts(data.repRangeAlerts);
            } else {
              toast.success("Treino concluído!");
              router.push("/session/completed");
            }
          },
          onError: (error) => {
            if (error instanceof SessionHasRejectedRecordsError) {
              const which = error.rejected
                .map((r) => `${r.exerciseName} (série ${r.seriesOrder})`)
                .join(", ");
              toast.error(
                `${error.message} ${which}. Refaça pelo menu de edição ou conclua assim mesmo.`,
                {
                  id: COMPLETE_REJECTED_TOAST_ID,
                  duration: 15000,
                  action: {
                    label: "Concluir assim mesmo",
                    onClick: () => handleConclude(true),
                  },
                },
              );
              return;
            }
            toast.error(error.message || "Erro ao concluir treino. Tente novamente.");
          },
        },
      );
    },
    [completeSession, router],
  );

  // Peso sugerido das séries de trabalho: no treino do programa (pela ordem
  // da série no plano) ou no dia da ficha semanal.
  const saveSuggestedWeight = useCallback(
    (exercise: Exercise, newWeight: number, markAsNew = false) => {
      const orders = Array.from(
        new Set(
          exercise.series
            .map((s, idx) => ({ type: s.type, order: program ? (s.order ?? idx + 1) : idx + 1 }))
            .filter((s) => isWorkSet(s.type))
            .map((s) => s.order),
        ),
      );
      const updates = orders.map((seriesOrder) => ({ seriesOrder, suggestedWeight: newWeight }));
      return program
        ? programService.setWorkoutSuggestedWeight(program.workoutId, exercise._id, updates, markAsNew)
        : trainingSheetService.bulkUpdateSuggestedWeight(dayOfWeek, exercise._id, updates, markAsNew);
    },
    [program, dayOfWeek],
  );

  const handleDismissRest = useCallback(() => {
    setShowRestTimer(false);
    setNextExercisePreview(null);
    stopRestTimer();
  }, [stopRestTimer]);

  const advanceEndOfSessionQueue = useCallback(() => {
    setEndOfSessionAlerts((prev) => {
      const next = prev.slice(1);
      if (next.length === 0) router.push("/session/completed");
      return next;
    });
  }, [router]);

  // O alerta também foi para o sino (para quando a conclusão sai da fila sem
  // ninguém na tela). Visto aqui, a notificação já está lida.
  const markAlertSeen = useCallback(
    (alert: RepRangeAlert | undefined) => {
      if (!alert?.notificationId) return;
      notificationService
        .markAsRead(alert.notificationId)
        .then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }))
        .catch(() => {});
    },
    [queryClient],
  );

  const handleAlertConfirm = useCallback(
    async (newWeight: number) => {
      const alert = endOfSessionAlerts[0];
      if (!alert) return;
      markAlertSeen(alert);

      const exercise = exercises.find((ex) => ex.name === alert.exerciseName);
      if (exercise) {
        await bestEffort(() => saveSuggestedWeight(exercise, newWeight), () =>
          toast.error(SUGGESTED_WEIGHT_NOT_SAVED, { id: "suggested-weight-offline" }),
        );
      }

      advanceEndOfSessionQueue();
    },
    [endOfSessionAlerts, exercises, saveSuggestedWeight, advanceEndOfSessionQueue, markAlertSeen],
  );

  const handleAlertDismiss = useCallback(() => {
    markAlertSeen(endOfSessionAlerts[0]);
    advanceEndOfSessionQueue();
  }, [advanceEndOfSessionQueue, endOfSessionAlerts, markAlertSeen]);

  const resolveLastWeight = useCallback(
    async (
      exerciseName: string,
      series: Series | undefined,
      loggedWeight?: number,
      previousWeight?: number | null,
    ) => {
      const earlyResolved = resolveDisplayValue({
        logged: loggedWeight,
        suggested: series?.suggestedWeight,
      });
      if (earlyResolved != null || !series) return earlyResolved;

      // Do cache, ou da rede com teto de espera; sem rede, nem tenta.
      const chartLast = await chartLastWeight(queryClient, exerciseName, series.type);

      return resolveDisplayValue({ chartLast, previousInSession: previousWeight });
    },
    [queryClient],
  );

  // A ordem aqui importa. Antes o indice da serie avancava primeiro e so
  // depois (apos resolver o peso na rede) o overlay de descanso aparecia —
  // por isso dava pra ver a proxima serie por um instante antes do
  // cronometro, e em rede lenta dava pra tocar em "concluir" de novo e pular
  // uma etapa do treino. Agora o descanso abre primeiro (o cronometro tem que
  // largar no momento exato em que a serie acabou), a troca de serie acontece
  // atras do overlay, e o card da proxima serie mostra um esqueleto enquanto
  // o peso nao resolve.
  const advanceAfterSeries = useCallback(
    async (restTime: number) => {
      const exercise = exercises[currentExerciseIndex];
      if (!exercise) return;

      setResolvedNextWeight(null);

      const nextIndex = nextStepIndex(steps, stepIndex, skippedExercisesRef.current);
      const nextStep = nextIndex === -1 ? undefined : steps[nextIndex];
      if (!nextStep) {
        handleConclude();
        return;
      }
      const nextExercise = exercises[nextStep.exerciseIndex];

      const withRest = restTime > 0;

      if (withRest) {
        setNextExercisePreview(null);
        setIsNextPreviewLoading(true);
        setRestDuration(restTime);
        setShowRestTimer(true);
        startRestTimer(restTime, null);
      }

      const nextTarget = {
        exerciseName: nextExercise.name,
        muscleGroup: nextExercise.muscleGroup,
        isNewExercise: nextStep.exerciseIndex !== currentExerciseIndex,
        series: nextExercise.series[nextStep.seriesIndex],
        seriesOrder: nextStep.seriesIndex + 1,
      };

      try {
        let lastWeight: number | null = null;

        if (withRest) {
          const logged = sessionData?.records?.find(
            (r) =>
              r.exerciseName === nextTarget.exerciseName &&
              r.seriesOrder === nextTarget.seriesOrder,
          );
          // Só serve de fallback se for da MESMA série (type) — senão o peso
          // de um aquecimento vaza pra prévia de uma série de trabalho.
          // Num circuito, a volta anterior do mesmo exercício também conta.
          const previousRecord =
            nextStep.seriesIndex > 0
              ? findLastSameTypeRecord(
                  sessionData?.records,
                  nextExercise.name,
                  nextTarget.series.type,
                  nextTarget.seriesOrder,
                )
              : null;

          lastWeight = await resolveLastWeight(
            nextTarget.exerciseName,
            nextTarget.series,
            logged?.weight,
            previousRecord?.weight ?? null,
          );

          const preview: NextExercisePreview = {
            name: nextTarget.exerciseName,
            muscleGroup: nextTarget.muscleGroup,
            isNewExercise: nextTarget.isNewExercise,
            seriesTypeLabel: SERIES_TYPE_LABEL[nextTarget.series.type],
            lastWeight,
            repsMin: nextTarget.series?.repsMin ?? null,
            repsMax: nextTarget.series?.repsMax ?? null,
            positionLabel: nextStep.round
              ? `VOLTA ${nextStep.round}/${nextStep.rounds}`
              : `SÉRIE ${nextStep.seriesIndex + 1} DE ${nextExercise.series.length}`,
            rirTarget: nextTarget.series.type === "warmup" ? null : (nextTarget.series.rirTarget ?? weekRirTarget),
          };

          setNextExercisePreview(preview);
          setContextNextExercise(preview);
          setResolvedNextWeight(lastWeight);
        }
      } finally {
        setIsNextPreviewLoading(false);

        // Avanca so no fim: com descanso, isso acontece escondido atras do
        // overlay; sem descanso, e a transicao direta pra proxima serie.
        setStepIndex(nextIndex);
      }
    },
    [
      currentExerciseIndex,
      steps,
      stepIndex,
      exercises,
      sessionData,
      handleConclude,
      startRestTimer,
      setContextNextExercise,
      resolveLastWeight,
      weekRirTarget,
    ],
  );

  // Resolve o platô "capturado" no registro que acabou de acontecer: ajusta
  // o peso sugerido (marcado como novo) ou só dispensa, e só então segue pro
  // fluxo normal de avanço/descanso que ficou represado em
  // handleSeriesConclude.
  const handlePlateauResolve = useCallback(
    async (newWeight?: number) => {
      const pending = pendingPlateauAlert;
      setPendingPlateauAlert(null);
      if (!pending) return;

      setIsAdvancing(true);
      try {
        if (newWeight != null) {
          const exercise = exercises[currentExerciseIndex];
          if (exercise) {
            await bestEffort(
              () =>
                Promise.all([
                  saveSuggestedWeight(exercise, newWeight, true),
                  actionPlateauAlert(pending.alert._id, newWeight),
                ]),
              () => toast.error(SUGGESTED_WEIGHT_NOT_SAVED, { id: "suggested-weight-offline" }),
            );
          }
        }
        await advanceAfterSeries(pending.restTime);
      } finally {
        setIsAdvancing(false);
      }
    },
    [pendingPlateauAlert, exercises, currentExerciseIndex, saveSuggestedWeight, advanceAfterSeries],
  );

  const handleSeriesConclude = async () => {
    if (isAdvancing || !seriesInputRef.current) return;
    setIsAdvancing(true);
    try {
      const ok = await seriesInputRef.current.check();
      if (!ok) return;
      const restTime = seriesInputRef.current.getRestTime();

      // Só uma série de trabalho recém-registrada tem promise pendente (o
      // backend só calcula plateauAlert nesse caso) — espera só por ela, com
      // teto de 1.2s, sem reintroduzir espera de rede pras demais séries.
      const pending = seriesInputRef.current.getPendingRecordResult();
      const result = pending ? await Promise.race([pending, waitFor(1200)]) : null;

      if (result?.plateauAlert) {
        setPendingPlateauAlert({
          alert: result.plateauAlert,
          restTime,
          weight: seriesInputRef.current.getWeight(),
        });
        return;
      }

      await advanceAfterSeries(restTime);
    } finally {
      setIsAdvancing(false);
    }
  };

  const handleSeriesSkip = async () => {
    if (isAdvancing) return;
    setIsAdvancing(true);
    try {
      const restTime =
        seriesInputRef.current?.getRestTime() ?? currentSeries?.restTime ?? 0;
      await advanceAfterSeries(restTime);
    } finally {
      setIsAdvancing(false);
    }
  };

  /**
   * Pula o exercício inteiro: as séries que faltam (e as voltas seguintes, no
   * circuito) saem da ordem, sem descanso. Dá para desfazer pelo aviso.
   */
  const handleExerciseSkip = () => {
    if (isAdvancing || !currentExercise) return;
    const exerciseIndex = currentExerciseIndex;
    const fromStep = stepIndex;
    skippedExercisesRef.current.add(exerciseIndex);
    const nextIndex = nextStepIndex(steps, stepIndex, skippedExercisesRef.current);
    if (nextIndex === -1) {
      handleConclude();
      return;
    }
    setResolvedNextWeight(null);
    setStepIndex(nextIndex);
    toast(`${currentExercise.name} pulado`, {
      id: "exercise-skipped",
      action: {
        label: "Desfazer",
        onClick: () => {
          skippedExercisesRef.current.delete(exerciseIndex);
          setStepIndex(fromStep);
        },
      },
    });
  };

  const titleLabel = (program?.title ?? DAY_FULL[dayOfWeek]).toUpperCase();
  /** Incremento e medida do exercício do alerta, para o passo do + / − da carga. */
  const alertExerciseStep = (exerciseName: string) => {
    const exercise = exercises.find((ex) => ex.name === exerciseName);
    return { increment: exercise?.increment, measureType: exercise?.measureType };
  };

  const progress = exerciseProgress(exercises, sessionData?.records, currentExerciseIndex);
  const actionsDisabled = completeSession.isPending || showRestTimer || isAdvancing;

  const renderReadOnlyBody = () => (
    <>
      {exercises.map((exercise) => (
        <StyledExerciseBlock key={exercise._id}>
          <StyledExerciseTitleRow>
            <DisplayTitle as="h2" $size={26}>
              {exercise.name}
            </DisplayTitle>
          </StyledExerciseTitleRow>
          <Eyebrow>{exercise.muscleGroup}</Eyebrow>
          <StyledSetList aria-label={`Séries de ${exercise.name}`}>
            {setRows(exercise, sessionData?.records, -1).map((row, i) => (
              <SetRow
                key={i}
                marker={row.marker}
                markerTone={row.markerTone}
                main={row.status === "done" ? row.main : "não feita"}
                meta={row.meta}
                status={row.status === "done" ? "done" : "skipped"}
              />
            ))}
          </StyledSetList>
        </StyledExerciseBlock>
      ))}
    </>
  );

  const renderActiveBody = () => {
    if (!currentExercise || !currentSeries) {
      return <Eyebrow>{strings.common.error}</Eyebrow>;
    }

    const loggedSet = sessionData!.records?.find(
      (ls) =>
        ls.exerciseName === currentExercise.name &&
        ls.seriesOrder === currentSeriesIndex + 1,
    );
    const restForTarget = currentSeries.suggestedRestTime ?? currentSeries.restTime;

    return (
      <>
        <SeriesChip type={currentSeries.type}>
          {seriesChipText(
            currentSeries,
            currentSeriesIndex,
            totalSeriesInExercise,
            step?.round ? { round: step.round, rounds: step.rounds ?? 1 } : undefined,
          )}
        </SeriesChip>
        <StyledExerciseTitleRow>
          <DisplayTitle>{currentExercise.name}</DisplayTitle>
          {currentSeries.suggestedWeightIsNew ? (
            <StyledNewWeight>Peso novo</StyledNewWeight>
          ) : (
            stagnantExercises.has(currentExercise.name) && (
              <StyledStagnant role="img" aria-label="Estagnado neste exercício" />
            )
          )}
        </StyledExerciseTitleRow>
        <StyledTarget>
          {targetLine(currentSeries, restForTarget ?? undefined, currentSeries.type === "warmup" ? null : weekRirTarget)}
        </StyledTarget>
        {lastTime && (
          <StyledLastTime>
            {lastTime.text}
            {lastTime.hint && <strong> · {lastTime.hint}</strong>}
          </StyledLastTime>
        )}

        <StyledSetList aria-label="Séries">
          {setRows(currentExercise, sessionData?.records, currentSeriesIndex).map((row, i) => (
            <SetRow
              key={i}
              marker={row.marker}
              markerTone={row.markerTone}
              main={row.main}
              meta={row.meta}
              status={row.status}
            />
          ))}
        </StyledSetList>

        <SeriesInputRow
          ref={seriesInputRef}
          key={`${currentExercise._id}-${currentSeriesIndex}`}
          exercise={currentExercise}
          series={currentSeries}
          seriesIndex={currentSeriesIndex}
          sessionId={sessionData!._id}
          loggedSet={loggedSet}
          resolvedWeight={resolvedNextWeight}
          previousWeight={previousSeriesWeight}
          previousReps={previousSeriesReps}
          previousRestTime={previousSeriesRestTime}
          dayOfWeek={program ? undefined : dayOfWeek}
          onReadyChange={setSeriesReady}
          weekRirTarget={weekRirTarget}
        />

        <StyledSkipRow>
          <StyledSkipButton type="button" onClick={() => void handleSeriesSkip()} disabled={actionsDisabled}>
            <SkipForward size={16} aria-hidden="true" />
            Pular série
          </StyledSkipButton>
          <StyledSkipButton type="button" onClick={handleExerciseSkip} disabled={actionsDisabled}>
            <ChevronsRight size={16} aria-hidden="true" />
            Pular exercício
          </StyledSkipButton>
        </StyledSkipRow>
      </>
    );
  };

  const seriesNumber = currentSeriesIndex + 1;

  return (
    <StyledPage>
      <StyledHeaderRow>
        <IconButton
          aria-label={isReadOnly ? "Voltar" : "Opções do treino"}
          onClick={isReadOnly ? onBack : () => setShowMenu(true)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </IconButton>
        <StyledHeaderTitle>
          {titleLabel}
          {!isReadOnly && exercises.length > 0
            ? ` · ${currentExerciseIndex + 1}/${exercises.length}`
            : ` · ${strings.workout.progressCounter(loggedCount, totalSeries)}`}
        </StyledHeaderTitle>
        {!isReadOnly && sessionData && (
          <IconButton aria-label="Editar séries registradas" onClick={() => setShowEditDrawer(true)}>
            <Edit3 size={18} aria-hidden="true" />
          </IconButton>
        )}
        <SyncStatus />
      </StyledHeaderRow>
      {!isReadOnly && exercises.length > 0 && (
        <StyledProgressBar aria-hidden="true" style={{ gridTemplateColumns: `repeat(${exercises.length}, minmax(0, 1fr))` }}>
          {progress.map((state, i) => (
            <StyledProgressSegment key={i} $state={state} />
          ))}
        </StyledProgressBar>
      )}

      {isLoading ? (
        <>
          <Skeleton $h={28} $radius={8} style={{ width: 180 }} />
          <Skeleton $h={88} />
          <Skeleton $h={160} />
        </>
      ) : !sessionData ? (
        <Eyebrow>{strings.common.error}</Eyebrow>
      ) : (
        <>
          {isReadOnly && (
            <StyledDoneBanner $skipped={sessionData.status === "skipped"}>
              {sessionData.status === "completed" ? (
                <CheckCircle2 size={22} strokeWidth={2} aria-hidden="true" />
              ) : (
                <MinusCircle size={22} strokeWidth={2} aria-hidden="true" />
              )}
              <div>
                <strong>
                  {sessionData.status === "completed"
                    ? strings.workout.completedTitle
                    : strings.workout.skippedTitle}
                </strong>
                <span>{strings.workout.readOnlyNotice}</span>
              </div>
            </StyledDoneBanner>
          )}

          {isReadOnly ? renderReadOnlyBody() : renderActiveBody()}

          {!isReadOnly && currentExercise && (
            <StyledBottomBar>
              <IconButton glass tone="brand" size={56} aria-label="Perguntar ao Coach" onClick={() => setShowCoach(true)}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
                </svg>
              </IconButton>
              <Button
                onClick={() => {
                  void handleSeriesConclude();
                }}
                disabled={actionsDisabled || !seriesReady}
                busy={showAdvancingFeedback}
              >
                {!showAdvancingFeedback && (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                )}
                {showAdvancingFeedback ? "Salvando" : `Concluir série ${seriesNumber}`}
              </Button>
            </StyledBottomBar>
          )}

          <GlassSheet open={showMenu} onClose={() => setShowMenu(false)} title="Treino">
            <ActionList
              items={[
                {
                  label: "Pular esta série",
                  description: `Série ${seriesNumber} de ${currentExercise?.name ?? ""}`,
                  icon: <SkipForward size={20} />,
                  disabled: actionsDisabled,
                  onSelect: () => {
                    setShowMenu(false);
                    void handleSeriesSkip();
                  },
                },
                {
                  label: "Pular este exercício",
                  description: currentExercise ? `As séries que faltam de ${currentExercise.name}` : undefined,
                  icon: <ChevronsRight size={20} />,
                  disabled: actionsDisabled,
                  onSelect: () => {
                    setShowMenu(false);
                    handleExerciseSkip();
                  },
                },
                {
                  label: "Editar séries registradas",
                  icon: <Edit3 size={20} />,
                  onSelect: () => {
                    setShowMenu(false);
                    setShowEditDrawer(true);
                  },
                },
                {
                  label: "Pausar treino",
                  description: "O tempo do treino para até você voltar",
                  icon: <Pause size={20} />,
                  disabled: pauseSession.isPending || isLocalSessionId(sessionData._id),
                  onSelect: () => {
                    setShowMenu(false);
                    pauseSession.mutate();
                  },
                },
                {
                  label: "Sair do treino",
                  description: "As séries feitas ficam salvas",
                  icon: <LogOut size={20} />,
                  onSelect: () => {
                    setShowMenu(false);
                    onBack();
                  },
                },
              ]}
            />
          </GlassSheet>

          <CoachSheet
            open={showCoach}
            onClose={() => setShowCoach(false)}
            context={currentExercise ? `${titleLabel} · ${currentExercise.name.toUpperCase()}` : titleLabel}
            workoutId={program?.workoutId}
            workoutTitle={program?.title}
            exerciseName={currentExercise?.name}
          />

          {showRestTimer && (
            <RestTimerOverlay
              visible={showRestTimer}
              restDuration={restDuration}
              onDismiss={handleDismissRest}
              onMinimize={() => router.push("/home")}
              nextExercise={nextExercisePreview}
              isNextLoading={isNextPreviewLoading}
            />
          )}

          {endOfSessionAlerts[0] && (
            <RepRangeAlertSheet
              alert={endOfSessionAlerts[0]}
              {...alertExerciseStep(endOfSessionAlerts[0].exerciseName)}
              currentWeight={seriesInputRef.current?.getWeight() ?? 0}
              onConfirm={(w) => { void handleAlertConfirm(w); }}
              onDismiss={handleAlertDismiss}
              queueLabel={
                endOfSessionAlertTotal > 1
                  ? `${endOfSessionAlertTotal - endOfSessionAlerts.length + 1} de ${endOfSessionAlertTotal}`
                  : undefined
              }
            />
          )}


          {pendingPlateauAlert && (
            <PlateauAlertSheet
              alert={pendingPlateauAlert.alert}
              {...alertExerciseStep(pendingPlateauAlert.alert.exerciseName)}
              currentWeight={pendingPlateauAlert.weight}
              onConfirm={(w) => { void handlePlateauResolve(w); }}
              onDismiss={() => { void handlePlateauResolve(); }}
            />
          )}

          {showEditDrawer && sessionData && (
            <SessionEditDrawer
              open={showEditDrawer}
              onClose={() => setShowEditDrawer(false)}
              session={sessionData}
              exercises={exercises}
            />
          )}
        </>
      )}
    </StyledPage>
  );
}
