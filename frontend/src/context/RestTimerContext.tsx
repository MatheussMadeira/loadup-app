"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { usePushNotifications } from "@/hooks/usePushNotifications";
import {
  clearRestTimer,
  formatEndedAgo,
  PUSH_EARLY_CANCEL_SECONDS,
  restoreRestTimer,
  saveRestTimer,
} from "@/lib/restTimerStorage";
import { pushNotificationService } from "@/services/pushNotificationService";

export interface NextExercisePreview {
  name: string;
  muscleGroup: string;
  isNewExercise: boolean;
  seriesTypeLabel: string;
  lastWeight: number | null;
  repsMin: number | null;
  repsMax: number | null;
  /** Fase R: "SÉRIE 4 DE 4" / "VOLTA 2/3" e o RIR alvo do card da próxima série. */
  positionLabel?: string;
  rirTarget?: number | null;
}

interface RestTimerContextValue {
  isActive: boolean;
  timeLeft: number;
  restDuration: number;
  nextExercise: NextExercisePreview | null;
  startRestTimer: (duration: number, next: NextExercisePreview | null) => void;
  /**
   * Preenche o card de "proxima serie" depois que o descanso ja comecou.
   * O cronometro tem que largar no instante em que a serie termina, mas o
   * peso sugerido pode depender de uma chamada de rede — entao o timer
   * comeca sem preview e o preview chega aqui quando resolve.
   */
  setNextExercise: (next: NextExercisePreview | null) => void;
  stopRestTimer: () => void;
  /** Timer (fase R): −15 s / +15 s no fim do descanso, sempre por timestamp. */
  adjustRestTimer: (deltaSeconds: number) => void;
  /** Instante do fim (ms), para "termina às HH:MM". */
  targetTime: number | null;
}

const RestTimerContext = createContext<RestTimerContextValue | null>(null);

const isVisible = () =>
  typeof document !== "undefined" && document.visibilityState === "visible";

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [isActive, setIsActive] = useState(false);
  const [targetTime, setTargetTime] = useState<number | null>(null);
  const [restDuration, setRestDuration] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [nextExercise, setNextExercise] = useState<NextExercisePreview | null>(null);
  const subscription = usePushNotifications();
  // targetTime do ciclo cujo push está agendado no servidor (null: nenhum).
  // Chaveado pelo ciclo, sobrevive a remounts do overlay (o provider vive no
  // layout) e, salvo junto do timer, a um descarte do PWA.
  const pushScheduledForRef = useRef<number | null>(null);

  // I9: reabre o descanso que estava rodando quando o PWA foi descartado.
  // Em efeito (não no useState inicial) para o HTML do servidor bater com o
  // primeiro render do cliente.
  useEffect(() => {
    const restored = restoreRestTimer<NextExercisePreview>();
    if (!restored) return;
    if (restored.kind === "ended") {
      // Sem som: o fim já passou com o app fechado.
      toast.info(`Descanso encerrado há ${formatEndedAgo(restored.endedAgoSeconds)}`, {
        id: "rest-ended-while-closed",
      });
      return;
    }
    const { timer } = restored;
    pushScheduledForRef.current = timer.pushScheduledFor;
    setRestDuration(timer.restDuration);
    setTimeLeft(Math.max(0, Math.round((timer.targetTime - Date.now()) / 1000)));
    setTargetTime(timer.targetTime);
    setNextExercise(timer.nextExercise);
    setIsActive(true);
  }, []);

  const persist = useCallback(() => {
    if (!targetTime) return;
    saveRestTimer({
      targetTime,
      restDuration,
      nextExercise,
      pushScheduledFor: pushScheduledForRef.current,
    });
  }, [targetTime, restDuration, nextExercise]);

  // Mantém o salvo em dia com o ciclo atual (início, preview que chega depois).
  useEffect(() => {
    if (isActive) persist();
  }, [isActive, persist]);

  const schedulePush = useCallback(() => {
    if (!isActive || !targetTime || !subscription) return;
    if (pushScheduledForRef.current === targetTime) return;

    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return;

    // Teto do backend (1–3600 s, mesmo limite do descanso de uma série).
    const delaySeconds = Math.min(3600, Math.round((targetTime - Date.now()) / 1000));
    // Visível e quase no fim: o som do app avisa; não vale agendar um push
    // que chegaria com o app em primeiro plano (I10).
    if (delaySeconds <= 0 || (isVisible() && delaySeconds <= PUSH_EARLY_CANCEL_SECONDS)) return;

    pushScheduledForRef.current = targetTime;
    persist();
    // Sem rede o push não é agendado; o descanso segue e o som do app avisa.
    pushNotificationService
      .schedulePush(
        {
          endpoint: json.endpoint,
          keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
        },
        delaySeconds,
      )
      .catch(() => {});
  }, [isActive, targetTime, subscription, persist]);

  const cancelScheduledPush = useCallback(() => {
    if (pushScheduledForRef.current === null) return;
    pushScheduledForRef.current = null;
    persist();
    const endpoint = subscription?.toJSON().endpoint;
    if (endpoint) pushNotificationService.cancelPush(endpoint).catch(() => {});
  }, [subscription, persist]);

  // Agenda o push assim que houver um ciclo ativo E a subscription estiver
  // disponível — o que pode acontecer bem depois do startRestTimer (o
  // subscribe é assíncrono). O delay é sempre recalculado a partir de
  // targetTime, então funciona não importa quando a subscription resolver.
  useEffect(() => {
    schedulePush();
  }, [schedulePush]);

  // I10: se o push foi cancelado no fim (app visível) e o usuário sai do app
  // antes de acabar, agenda de novo para o tempo que falta.
  useEffect(() => {
    if (!isActive) return;
    const onVisibility = () => {
      if (!isVisible()) schedulePush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [isActive, schedulePush]);

  useEffect(() => {
    if (!isActive || !targetTime) return;

    const interval = setInterval(() => {
      const remaining = Math.round((targetTime - Date.now()) / 1000);
      const clamped = Math.max(0, remaining);
      setTimeLeft(clamped);

      // I10: com o app na tela, o fim é avisado pelo som do app. O push
      // chegaria com o app em primeiro plano; no iOS, push sem notificação
      // visível conta como violação e o Safari acaba revogando a
      // subscription. Cancela um pouco antes do fim, para o cancelamento
      // chegar antes do disparo.
      if (
        remaining <= PUSH_EARLY_CANCEL_SECONDS &&
        isVisible() &&
        pushScheduledForRef.current !== null
      ) {
        cancelScheduledPush();
      }

      if (remaining <= 0) {
        clearInterval(interval);
        setIsActive(false);
        setTargetTime(null);
        clearRestTimer();
        // Notifica todos os listeners (overlay ou widget) que o timer acabou
        window.dispatchEvent(new CustomEvent("rest-timer-end"));
      }
    }, 500);

    return () => clearInterval(interval);
  }, [isActive, targetTime, cancelScheduledPush]);

  const startRestTimer = useCallback(
    (duration: number, next: NextExercisePreview | null) => {
      setRestDuration(duration);
      setTimeLeft(duration);
      setTargetTime(Date.now() + duration * 1000);
      setNextExercise(next);
      setIsActive(true);
    },
    [],
  );

  const adjustRestTimer = useCallback(
    (deltaSeconds: number) => {
      if (!isActive || !targetTime) return;
      const now = Date.now();
      // Nunca termina no passado: no mínimo 1 s a partir de agora.
      const next = Math.max(now + 1000, targetTime + deltaSeconds * 1000);
      const applied = Math.round((next - targetTime) / 1000);
      setRestDuration((d) => Math.max(1, d + applied));
      setTimeLeft(Math.max(0, Math.round((next - now) / 1000)));
      // O push agendado é trocado pelo efeito de agendamento (o backend
      // guarda um por aparelho e substitui). Perto do fim com o app na tela,
      // o som avisa: tira o push que ficaria para trás.
      if (
        pushScheduledForRef.current !== null &&
        isVisible() &&
        (next - now) / 1000 <= PUSH_EARLY_CANCEL_SECONDS
      ) {
        cancelScheduledPush();
      }
      setTargetTime(next);
    },
    [isActive, targetTime, cancelScheduledPush],
  );

  const stopRestTimer = useCallback(() => {
    // Dismiss manual (ex.: "Começar agora"/"Pular descanso") antes do fim:
    // cancela o push já agendado pra não sobrar notificação "atrasada".
    if (isActive && targetTime && pushScheduledForRef.current !== null) {
      cancelScheduledPush();
    }
    pushScheduledForRef.current = null;
    clearRestTimer();
    setIsActive(false);
    setTargetTime(null);
    setTimeLeft(0);
    setNextExercise(null);
  }, [isActive, targetTime, cancelScheduledPush]);

  const value = useMemo(
    () => ({
      isActive,
      timeLeft,
      restDuration,
      nextExercise,
      startRestTimer,
      setNextExercise,
      stopRestTimer,
      adjustRestTimer,
      targetTime,
    }),
    [
      isActive,
      timeLeft,
      restDuration,
      nextExercise,
      startRestTimer,
      stopRestTimer,
      adjustRestTimer,
      targetTime,
    ],
  );

  return (
    <RestTimerContext.Provider value={value}>
      {children}
    </RestTimerContext.Provider>
  );
}

export function useRestTimer() {
  const ctx = useContext(RestTimerContext);
  if (!ctx) throw new Error("useRestTimer must be used within a RestTimerProvider");
  return ctx;
}
