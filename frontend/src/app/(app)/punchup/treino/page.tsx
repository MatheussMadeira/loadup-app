"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { PuCard, PuPage, Text } from "@/components/punchup/ui";
import { drainSoon, queuePunchupPain, useCompletePunchup, usePunchupContent, usePunchupProgress } from "@/hooks/usePunchup";
import { getPunchupAudio } from "@/lib/punchup/audio";
import { buildTimeline, elapsedSec, roundToSkip } from "@/lib/punchup/engine";
import { estimateXp, itemSeconds, resolveBlocks, templateMap } from "@/lib/punchup/plan";
import {
  blockDoneAt,
  completeLap,
  completionPayload,
  endEarly,
  finishBlock,
  FinishForm as FinishFormValues,
  isRoundBlock,
  loadRun,
  pauseRun,
  PunchupRun,
  resumeRun,
  plannedRounds,
  saveRun,
  skipNextBlock,
  skippedIn,
  skipRestOfBlock,
  skipRound,
  startNextBlock,
  toggleItem,
} from "@/lib/punchup/run";
import { CallContext, effectiveCadence } from "@/lib/punchup/calls";
import { clampCallRate, getPunchupVoice } from "@/lib/punchup/voice";
import { createWakeLock } from "@/lib/punchup/wakeLock";
import { tokenStorage } from "@/lib/tokenStorage";
import type { PunchupEquipment, PunchupPain, PunchupStance } from "@/types/punchup";

import { Checklist } from "./Checklist";
import { FinishForm, FinishResult, FinishXp } from "./Finish";
import { PainScreen, PausedScreen, TransitionScreen } from "./Overlays";
import { RoundRunner } from "./RoundRunner";

const DEFAULT_SETTINGS = { voice: true, bellVolume: 0.8, cadenceMinSec: null as number | null, cadenceMaxSec: null as number | null };

/**
 * Treino do PunchUp: blocos em sequência (itens ou rounds), troca de bloco,
 * pausa, dor e fim. O estado mora no aparelho (lib/punchup/run) e o início,
 * a dor e a conclusão vão pela fila offline.
 */
export default function PunchupWorkoutPage() {
  const router = useRouter();
  const content = usePunchupContent();
  const progress = usePunchupProgress();
  const complete = useCompletePunchup();
  const [run, setRunState] = useState<PunchupRun | null | undefined>(undefined);
  const [painOpen, setPainOpen] = useState(false);
  const [outcome, setOutcome] = useState<FinishResult | null>(null);
  const [online, setOnline] = useState(true);
  const [wakeActive, setWakeActive] = useState(false);
  /** Muda a cada pulo ou desfazer: o round passa o salto do relógio em silêncio. */
  const [quietJump, setQuietJump] = useState(0);
  const wake = useRef(createWakeLock());

  useEffect(() => {
    setRunState(loadRun(tokenStorage.getUserId()));
    const update = () => setOnline(navigator.onLine !== false);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const setRun = useCallback((next: PunchupRun | null) => {
    saveRun(next);
    setRunState(next);
  }, []);

  /** Pular round ou bloco com "Desfazer" por alguns segundos, como no pular exercício da musculação. */
  const skipWithUndo = useCallback(
    (before: PunchupRun, after: PunchupRun, message: string) => {
      if (after === before) return;
      setQuietJump((n) => n + 1);
      setRun(after);
      toast(message, {
        id: "punchup-skip",
        duration: 6000,
        action: {
          label: "Desfazer",
          onClick: () => {
            setQuietJump((n) => n + 1);
            setRun(before);
          },
        },
      });
    },
    [setRun],
  );

  const session = run ? content.data?.sessions.find((s) => s.slug === run.slug) : undefined;
  const templates = useMemo(() => templateMap(content.data?.templates ?? []), [content.data]);
  const blocks = useMemo(
    () => (session && run ? resolveBlocks(session, { short: run.short, equipment: run.equipment }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, run?.short, run?.equipment.join(",")],
  );
  const block = run ? blocks[run.blockIndex] : undefined;
  const timeline = useMemo(() => (block && isRoundBlock(block) ? buildTimeline(block, templates) : null), [block, templates]);
  const settings = progress.data?.settings ?? DEFAULT_SETTINGS;
  // Chamadas da voz (P4): biblioteca do nível da sessão, cadência e semente por sessão e bloco.
  const runClientId = run?.clientId;
  const runBlockIndex = run?.blockIndex;
  const runLevel = run?.level;
  const runEquipment = run?.equipment.join(",") ?? "";
  const { cadenceMinSec, cadenceMaxSec } = settings;
  const stance = (settings as { stance?: PunchupStance }).stance ?? "orthodox";
  const speechRate = clampCallRate((settings as { voiceRate?: number }).voiceRate);
  useEffect(() => getPunchupVoice().setCallRate(speechRate), [speechRate]);
  const callContext = useMemo<CallContext | null>(
    () =>
      runClientId && runLevel && runBlockIndex !== undefined
        ? {
            library: content.data?.library,
            level: runLevel,
            cadence: effectiveCadence(runLevel, content.data?.cadence, { cadenceMinSec, cadenceMaxSec }),
            seed: `${runClientId}:${runBlockIndex}`,
            equipment: runEquipment ? (runEquipment.split(",") as PunchupEquipment[]) : [],
            stance,
            speechRate,
          }
        : null,
    [runClientId, runBlockIndex, runLevel, runEquipment, content.data, cadenceMinSec, cadenceMaxSec, stance, speechRate],
  );

  // Tela acesa enquanto há treino; solta no fim.
  const training = !!run && run.stage !== "finish";
  useEffect(() => {
    const lock = wake.current;
    const stop = lock.keepOnVisible(setWakeActive);
    if (training) void lock.acquire();
    else void lock.release();
    return () => {
      stop();
    };
  }, [training]);
  useEffect(() => () => void wake.current.release(), []);

  // Saiu da tela do treino (botão, aba ou gesto de voltar) com o round correndo:
  // pausa e cala a voz. Volta pelo botão flutuante do PunchUp.
  useEffect(
    () => () => {
      // Depois do commit: no modo estrito do dev o efeito desmonta e monta de
      // novo na mesma tela, e aí não é saída.
      window.setTimeout(() => {
        if (window.location.pathname === "/punchup/treino") return;
        getPunchupVoice().cancel();
        const current = loadRun(tokenStorage.getUserId());
        if (current?.stage === "block" && current.clock && current.clock.pausedAt === null) {
          saveRun(pauseRun(current, Date.now()));
        }
      }, 0);
    },
    [],
  );

  const exit = useCallback(() => {
    router.push("/home");
  }, [router]);

  if (run === undefined) return null;

  if (!run && !outcome) {
    return (
      <PuPage $nav={false}>
        <PuCard $dashed>
          <Text>Nenhum treino do PunchUp em andamento.</Text>
          <Link href="/punchup" className="inline-link">
            Ir para o PunchUp ›
          </Link>
        </PuCard>
      </PuPage>
    );
  }

  if (outcome) {
    return (
      <PuPage $nav={false}>
        <FinishXp outcome={outcome} onDone={() => router.replace("/punchup")} />
      </PuPage>
    );
  }

  const r = run!;
  if (!content.data || !session || !block) {
    return (
      <PuPage $nav={false}>
        <PuCard $dashed>
          <Text>{content.isLoading ? "Carregando a sessão…" : "Sessão indisponível neste aparelho."}</Text>
          <Link href="/punchup" className="inline-link">
            Voltar ao PunchUp
          </Link>
        </PuCard>
      </PuPage>
    );
  }

  /** O que já foi feito do bloco atual (encerrar no meio), sem os rounds pulados. */
  const partial = () => {
    if (timeline && r.clock) {
      return blockDoneAt(timeline, elapsedSec(r.clock, Date.now()), block, skippedIn(r, r.blockIndex));
    }
    const lapSec = block.kind === "circuit" ? r.checked.reduce((s, i) => s + itemSeconds(block.items![i]), 0) : 0;
    return { workSec: lapSec, shadowRounds: 0 };
  };

  const reportPain = (outcome: PunchupPain["outcome"]) => {
    const pain: PunchupPain = { outcome, at: new Date().toISOString() };
    void queuePunchupPain(r.clientId, pain).then(drainSoon);
    return pain;
  };

  const onPainStop = () => {
    const pain = reportPain("stopped");
    setPainOpen(false);
    setRun(endEarly({ ...r, pain }, partial(), Date.now()));
  };
  const onPainDiscomfort = () => {
    const pain = reportPain("discomfort");
    setPainOpen(false);
    setRun({ ...r, pain: r.pain?.outcome === "stopped" ? r.pain : pain });
  };

  const plannedShadow = blocks.filter((b) => b.kind === "shadow").reduce((n, b) => n + (b.rounds?.length ?? 0), 0);
  const roundWord = (n: number) => (n === 1 ? "round" : "rounds");

  if (r.stage === "finish") {
    const submit = (form: FinishFormValues) => {
      const payload = completionPayload(r, form);
      complete.mutate(
        { sessionClientId: r.clientId, payload },
        {
          onSuccess: (res) => {
            setRun(null);
            if (res.kind === "done") setOutcome({ kind: "done", result: res.result });
            else {
              setOutcome({
                kind: "queued",
                estimate: estimateXp(content.data!.xpRules, {
                  level: r.level,
                  workSec: payload.workSec,
                  completedAll: payload.completedAll,
                  partial: r.endedEarly || (!payload.completedAll && !payload.skippedRounds?.length),
                  short: r.short,
                }),
                progress: progress.data,
              });
            }
          },
          onError: (e) => toast.error(e instanceof Error ? e.message : "Não deu para salvar o treino."),
        },
      );
    };
    return (
      <PuPage $nav={false}>
        <FinishForm
          run={r}
          plannedShadowRounds={plannedShadow}
          plannedRounds={plannedRounds(blocks)}
          busy={complete.isPending}
          onSubmit={submit}
        />
      </PuPage>
    );
  }

  if (r.stage === "transition") {
    const next = blocks[r.blockIndex + 1];
    return (
      <TransitionScreen
        done={block}
        next={next}
        nextNumber={r.blockIndex + 2}
        total={blocks.length}
        templates={templates}
        endsAt={r.transitionEndsAt ?? Date.now()}
        onStart={() => {
          void getPunchupAudio().unlock();
          setRun(startNextBlock(r, blocks, Date.now()));
        }}
        warnTest={r.isTest && !!next.rounds?.length}
        onExit={exit}
        onSkip={() => skipWithUndo(r, skipNextBlock(r, blocks, Date.now()), `${next.title} pulado`)}
      />
    );
  }

  const info = `${session.title} · bloco ${r.blockIndex + 1} de ${blocks.length}`;

  if (timeline && r.clock) {
    const clock = r.clock;
    const skipOne = (roundIndex: number, resume: boolean) => {
      const now = Date.now();
      const moved = skipRound(r, block, timeline, roundIndex, now);
      skipWithUndo(r, resume ? resumeRun(moved, now) : moved, `Round ${roundIndex + 1} pulado`);
    };
    // Pausado: "Pular este round" no meio dele; no descanso (ou no preparar), o próximo.
    const pausedT = clock.pausedAt !== null ? elapsedSec(clock, clock.pausedAt) : null;
    const pausedRound = pausedT !== null ? roundToSkip(timeline, pausedT) : null;
    const inRound = pausedT !== null && timeline.steps.some((s) => s.kind === "segment" && s.startSec <= pausedT && pausedT < s.endSec);
    return (
      <>
        <RoundRunner
          key={r.blockIndex}
          run={r}
          block={block}
          templates={templates}
          settings={settings}
          calls={callContext!}
          online={online}
          wakeLockActive={wakeActive}
          onPause={() => setRun(pauseRun(r, Date.now()))}
          onChangeClock={(clock) => setRun({ ...r, clock })}
          onBlockDone={(done) => setRun(finishBlock(loadRun(r.userId) ?? r, blocks, done, Date.now()))}
          quietJump={quietJump}
          onSkipRound={(i) => skipOne(i, false)}
          onSkipBlock={() => {
            const left = (block.rounds?.length ?? 0) - (roundToSkip(timeline, elapsedSec(clock, Date.now())) ?? 0);
            skipWithUndo(r, skipRestOfBlock(r, blocks, timeline, Date.now()), `${block.title}: ${left} ${roundWord(left)} ${left === 1 ? "pulado" : "pulados"}`);
          }}
        />
        {r.clock.pausedAt !== null && !painOpen && (
          <PausedScreen
            info={info}
            skipLabel={pausedRound === null ? null : inRound ? "Pular este round" : "Pular próximo round"}
            warnTest={r.isTest}
            onSkipRound={() => pausedRound !== null && skipOne(pausedRound, true)}
            onResume={() => {
              void getPunchupAudio().unlock();
              setRun(resumeRun(r, Date.now()));
            }}
            onPain={() => setPainOpen(true)}
            onEnd={() => setRun(endEarly(r, partial(), Date.now()))}
            onExit={exit}
          />
        )}
        {painOpen && <PainScreen onStop={onPainStop} onDiscomfort={onPainDiscomfort} />}
      </>
    );
  }

  return (
    <PuPage $nav={false}>
      <Checklist
        run={r}
        block={block}
        blockNumber={r.blockIndex + 1}
        blockCount={blocks.length}
        glossary={content.data.glossary}
        online={online}
        onToggle={(i) => setRun(toggleItem(loadRun(r.userId) ?? r, i))}
        onCompleteLap={() => {
          const lapSec = block.kind === "circuit" ? r.checked.reduce((s, i) => s + itemSeconds(block.items![i]), 0) : 0;
          const withWork = { ...r, workSecDone: r.workSecDone + lapSec };
          const lap = completeLap(withWork, block, Date.now());
          setRun(lap.blockDone ? finishBlock(lap.run, blocks, { workSec: 0, shadowRounds: 0 }, Date.now()) : lap.run);
        }}
        onSkipRest={() => setRun({ ...r, lapRestEndsAt: null })}
        onExit={exit}
        onPain={() => setPainOpen(true)}
        onEnd={() => setRun(endEarly(r, partial(), Date.now()))}
      />
      {painOpen && <PainScreen onStop={onPainStop} onDiscomfort={onPainDiscomfort} />}
    </PuPage>
  );
}
