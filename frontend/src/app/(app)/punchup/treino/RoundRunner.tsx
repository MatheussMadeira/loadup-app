"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styled, { css } from "styled-components";

import { Chip, WarnIcon, formatClock } from "@/components/punchup/ui";
import { ComboChips, SegmentBar } from "@/components/punchup/visuals";
import { getPunchupAudio } from "@/lib/punchup/audio";
import { CallContext, segmentNote } from "@/lib/punchup/calls";
import type { ComboStance } from "@/lib/punchup/combo";
import {
  buildTimeline,
  elapsedSec,
  EngineView,
  eventsBetween,
  eventsToPlay,
  skipStep,
  viewAt,
} from "@/lib/punchup/engine";
import type { TemplateMap } from "@/lib/punchup/plan";
import { BlockDone, blockDoneAt, PunchupRun, skippedIn } from "@/lib/punchup/run";
import { getPunchupVoice } from "@/lib/punchup/voice";
import type { PunchupSettings, RoundSegment, SessionBlock } from "@/types/punchup";

const PHASE_LABEL = { prepare: "Prepare-se", work: "Trabalho", burst: "Explosão", rest: "Descanso" } as const;
const SEGMENT_LABEL = {
  free: "Livre",
  combo: "Combo",
  footwork: "Footwork",
  defense: "Defesa",
  burst: "Explosão",
  rest: "Descanso",
  instruction: "Instrução",
  lead: "Mão da frente",
  rear: "Mão de trás",
} as const;
/** Linha embaixo do nome da fase: o que fazer agora e o que vem depois. */
function phaseSubtitle(view: EngineView, segments?: RoundSegment[]): string {
  const step = view.step;
  if (!step) return "";
  if (step.kind === "prepare") return "Celular no chão, a uns 2 m, tela para você";
  if (step.kind === "rest") return "Respire pelo nariz, ande devagar";
  const seg = step.segment;
  if (!seg) return step.cues;
  const until = formatClock(Math.round(step.endSec - step.roundStartSec));
  const next = segments?.[step.segIndex + 1];
  const head = `${SEGMENT_LABEL[seg.type]} até ${until}`;
  return next ? `${head} · depois ${SEGMENT_LABEL[next.type].toLowerCase()}` : head;
}

/** Quanto tempo a faixa visual de um aviso sonoro fica na tela. */
const FLASH_MS = 2500;

interface Props {
  run: PunchupRun;
  block: SessionBlock;
  templates: TemplateMap;
  settings: Pick<PunchupSettings, "voice" | "bellVolume">;
  /** Biblioteca, nível, cadência e semente das chamadas (P4). */
  calls: CallContext;
  online: boolean;
  wakeLockActive: boolean;
  onPause: () => void;
  onChangeClock: (clock: NonNullable<PunchupRun["clock"]>) => void;
  onBlockDone: (done: BlockDone) => void;
  /** Descanso: pular o próximo round ou ir direto ao próximo bloco. */
  onSkipRound: (roundIndex: number) => void;
  onSkipBlock: () => void;
  /** Muda a cada pulo (ou desfazer): o salto do relógio passa sem tocar os avisos do meio. */
  quietJump: number;
}

/**
 * Round em modo distância (SPEC: ler a 2 m). Um quadro a cada ~200 ms lê a
 * hora, calcula a fase pelo endAt e toca os avisos do intervalo; depois de
 * um salto (tela apagada), só o último. Todo som tem equivalente visual.
 */
export function RoundRunner({
  run,
  block,
  templates,
  settings,
  calls,
  online,
  wakeLockActive,
  onPause,
  onChangeClock,
  onBlockDone,
  onSkipRound,
  onSkipBlock,
  quietJump,
}: Props) {
  const timeline = useMemo(() => buildTimeline(block, templates, { calls }), [block, templates, calls]);
  const clock = run.clock!;
  const [now, setNow] = useState(() => Date.now());
  const [audioStatus, setAudioStatus] = useState(() => getPunchupAudio().status());
  const [flash, setFlash] = useState<{ text: string; until: number } | null>(null);
  const prevT = useRef<number | null>(null);
  const quietSeen = useRef(quietJump);
  const finished = useRef(false);
  const skippedKey = skippedIn(run, run.blockIndex).join(",");
  const skipped = useMemo(() => (skippedKey ? skippedKey.split(",").map(Number) : []), [skippedKey]);
  /** Na prova, pular reprova: o primeiro toque só avisa. */
  const [confirmSkip, setConfirmSkip] = useState<"round" | "block" | null>(null);
  const audio = getPunchupAudio();
  const voice = getPunchupVoice();

  useEffect(() => audio.setVolume(settings.bellVolume ?? 0.8), [audio, settings.bellVolume]);

  // Treino reaberto (recarregou a página): sem contexto de som ainda. Tenta
  // criar; onde o navegador exige um toque, fica a faixa "Som pausado".
  useEffect(() => {
    if (audio.status() === "unavailable") void audio.unlock().then(setAudioStatus);
  }, [audio]);

  const t = elapsedSec(clock, now);
  const view = viewAt(timeline, t);

  const tick = useCallback(() => {
    const current = Date.now();
    setNow(current);
    setAudioStatus(audio.status());
    const time = elapsedSec(clock, current);
    if (quietSeen.current !== quietJump) {
      // Round pulado ou desfeito: sem sinos e combos do trecho saltado.
      quietSeen.current = quietJump;
      prevT.current = time;
    }
    const from = prevT.current ?? time;
    prevT.current = time;
    const finish = () => {
      if (finished.current) return;
      finished.current = true;
      onBlockDone(blockDoneAt(timeline, timeline.totalSec, block, skipped));
    };
    const events = eventsToPlay(eventsBetween(timeline, from, time), time - from);
    for (const e of events) {
      if (e.type === "combo") {
        if (settings.voice && e.call) voice.sayCall(e.call.speech);
        // Lembrete (P5): toda fala tem equivalente visual.
        if (e.call?.kind === "reminder") setFlash({ text: `Lembrete · ${e.call.speech}`, until: current + FLASH_MS });
        continue;
      }
      if (e.type === "blockDone") {
        finish();
        continue;
      }
      audio.play(e.type, { n: e.n });
      if (e.type === "segment") setFlash({ text: "Troca de segmento · bipe duplo agudo", until: current + FLASH_MS });
      if (e.type === "bell") setFlash({ text: "Sino · round valendo", until: current + FLASH_MS });
    }
    // Pulou o último round (ou reabriu depois do fim): o bloco acaba mesmo sem o aviso.
    if (time >= timeline.totalSec && clock.pausedAt === null) finish();
  }, [audio, voice, clock, timeline, settings.voice, onBlockDone, block, skipped, quietJump]);

  useEffect(() => {
    tick();
    const id = window.setInterval(tick, 200);
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [tick]);

  const reactivate = async () => setAudioStatus(await audio.unlock());

  const step = view.step;
  const roundSegments = step && step.kind === "segment" ? timeline.rounds[step.roundIndex]?.segments : undefined;
  const nextRoundSegments = step && step.kind !== "segment" ? timeline.rounds[step.roundIndex]?.segments : undefined;
  const showFlash = flash && flash.until > now ? flash.text : null;
  const note = step?.kind === "segment" && step.segment ? segmentNote(step.segment, calls.equipment) : null;

  return (
    <Screen $phase={view.phase} $last10={view.last10} data-phase={view.phase}>
      {audioStatus !== "running" && (
        <SoundBanner type="button" onClick={() => void reactivate()}>
          <WarnIcon size={28} />
          <span>
            <strong>Som pausado pelo celular</strong>
            <span>Toque aqui para reativar o sino</span>
          </span>
        </SoundBanner>
      )}

      <header>
        {step?.kind === "rest" ? (
          <div>
            <span className="round">
              Round {step.roundIndex}/{timeline.rounds.length} {skipped.includes(step.roundIndex - 1) ? "pulado" : "feito"}
            </span>
            <span className="theme">Próximo: round {step.roundIndex + 1}</span>
          </div>
        ) : (
          <div>
            <span className="round">
              Round {Math.min((step?.roundIndex ?? 0) + 1, timeline.rounds.length)}/{timeline.rounds.length}
            </span>
            <span className="theme">{step?.roundTitle}</span>
          </div>
        )}
        <div className="status">
          {wakeLockActive && (
            <span className="awake">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              Tela acesa
            </span>
          )}
          {!online && <span className="mono">Sem internet · salvo no aparelho</span>}
        </div>
      </header>

      <PhaseLabel $phase={view.phase}>
        <span className="name">{PHASE_LABEL[view.phase]}</span>
        <span className="sub">{phaseSubtitle(view, roundSegments)}</span>
      </PhaseLabel>

      <Timer $last10={view.last10} $prepare={view.phase === "prepare"} $rest={view.phase === "rest"} aria-live="off" aria-label={`Faltam ${formatClock(view.clockSec)}`}>
        {view.phase === "prepare" ? view.clockSec : formatClock(view.clockSec)}
      </Timer>

      {roundSegments && <SegmentBar segments={roundSegments} progress={view.roundProgress} ink={view.phase === "burst" ? "#FFFFFF" : "var(--lu-text)"} />}

      <Body view={view} voiceOn={settings.voice} nextRoundSegments={nextRoundSegments} note={note} stance={calls.stance} />

      <div className="chips">
        {view.phase === "prepare" && (
          <>
            <Chip $tone="ink">Bipes 3 · 2 · 1</Chip>
            <Chip $tone="ink">Sino abre o round</Chip>
          </>
        )}
        {view.last10 && <Chip $tone="ink">Tac · tac · 10 s finais</Chip>}
        {showFlash && !view.last10 && <Chip $tone="ink">{showFlash}</Chip>}
        {view.phase === "rest" && step?.kind === "rest" && !confirmSkip && (
          <div className="restActions">
            <Chip $tone="ink" className="hint">
              Bipes em 3 · 2 · 1
            </Chip>
            <button type="button" className="skip primary" onClick={() => onChangeClock(skipStep(clock, timeline, Date.now()))}>
              Pular descanso
            </button>
            <button
              type="button"
              className="skip"
              onClick={() => (run.isTest ? setConfirmSkip("round") : onSkipRound(step.roundIndex))}
            >
              Pular round {step.roundIndex + 1}
            </button>
            <button type="button" className="skip" onClick={() => (run.isTest ? setConfirmSkip("block") : onSkipBlock())}>
              Pular resto do bloco
            </button>
          </div>
        )}
        {view.phase === "rest" && step?.kind === "rest" && confirmSkip && (
          <div className="confirm" role="alertdialog" aria-label="Pular na prova">
            <strong>Na prova, pular round reprova.</strong>
            <span>Dá para fazer a prova de novo depois.</span>
            <div>
              <button
                type="button"
                className="skip danger"
                onClick={() => {
                  setConfirmSkip(null);
                  if (confirmSkip === "round") onSkipRound(step.roundIndex);
                  else onSkipBlock();
                }}
              >
                {confirmSkip === "round" ? "Pular e reprovar" : "Pular bloco e reprovar"}
              </button>
              <button type="button" className="skip" onClick={() => setConfirmSkip(null)}>
                Voltar
              </button>
            </div>
          </div>
        )}
      </div>

      <PauseButton type="button" onClick={onPause} $phase={view.phase}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
          <path d="M8 5v14M16 5v14" />
        </svg>
        Pausar · senti dor
      </PauseButton>
    </Screen>
  );
}

function Body({
  view,
  voiceOn,
  nextRoundSegments,
  note,
  stance,
}: {
  view: EngineView;
  voiceOn: boolean;
  nextRoundSegments?: RoundSegment[];
  note: { text: string; detail?: string } | null;
  stance?: ComboStance;
}) {
  const step = view.step;
  if (!step) return null;
  if (step.kind === "rest" || step.kind === "prepare") {
    return (
      <NextCard>
        <span className="mono">{step.kind === "rest" ? `Próximo · round ${step.roundIndex + 1}/${step.roundCount}` : "Primeiro round"}</span>
        <strong>{step.roundTitle}</strong>
        <span>{step.cues}</span>
        {step.combos.length > 0 && (
          <div className="combos">
            {step.combos.map((c) => (
              <ComboChips key={c} combo={c} stance={stance} />
            ))}
          </div>
        )}
        {nextRoundSegments && <SegmentBar segments={nextRoundSegments} height={10} ink="#0A0A0B" />}
        {step.kind === "rest" && view.clockSec <= 3 && <span className="count">{view.clockSec}</span>}
      </NextCard>
    );
  }
  const call = view.call;
  if (call?.kind === "instruction") {
    // Potência de tronco (P5): a instrução do minuto, grande, sem combos.
    return (
      <ComboArea>
        <span className="mono">{step.segment ? SEGMENT_LABEL[step.segment.type] : "Instrução"}</span>
        <p className="drill">{call.title}</p>
        {call.detail && <p className="detail">{call.detail}</p>}
      </ComboArea>
    );
  }
  if (call?.kind === "drill") {
    return (
      <ComboArea>
        <span className="mono">Footwork</span>
        <p className="drill">{call.title}</p>
        {call.detail && <p className="detail">{call.detail}</p>}
      </ComboArea>
    );
  }
  if (view.combo) {
    return (
      <ComboArea>
        <span className="mono">{call?.kind === "defense" ? "Defesa e contra" : "Combo chamado"}</span>
        <ComboChips combo={view.combo} size="lg" inverted={view.phase === "burst"} stance={stance} />
        {view.nextComboInSec !== null && (
          <span className="mono">
            {voiceOn ? "Voz chama o próximo" : "Próximo combo"} em {view.nextComboInSec} s
          </span>
        )}
        {note && (
          <div className="note">
            {note.text && <strong>{note.text}</strong>}
            {note.detail && <span>{note.detail}</span>}
          </div>
        )}
      </ComboArea>
    );
  }
  return (
    <ComboArea>
      {call?.title && call.kind !== "burst" && <p className="drill">{call.title}</p>}
      <p className="cues">{view.phase === "burst" ? "Socos rápidos, tudo que tiver" : step.cues}</p>
      <span className="mono">Ritmo {step.segment?.intensity === 3 ? "forte" : step.segment?.intensity === 2 ? "moderado" : "leve"}</span>
    </ComboArea>
  );
}

const Screen = styled.div<{ $phase: EngineView["phase"]; $last10: boolean }>`
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: calc(var(--safe-top) + 20px) 20px calc(28px + 76px + 28px + env(safe-area-inset-bottom, 0px));
  overflow: hidden;
  --pu-prep-text: #7cc8ff;
  [data-theme="light"] & {
    --pu-prep-text: #1a5f8f;
  }
  background: var(--pu-work-bg);
  color: var(--pu-work-ink);
  transition: background var(--lu-dur-sheet) var(--lu-ease);
  ${({ $phase }) =>
    $phase === "burst" &&
    css`
      background: var(--pu-burst-bg);
      color: var(--pu-burst-ink);
    `}
  ${({ $phase }) =>
    $phase === "rest" &&
    css`
      background: var(--pu-rest-bg);
      color: var(--pu-rest-ink);
    `}
  ${({ $last10 }) =>
    $last10 &&
    css`
      box-shadow: inset 0 0 0 10px var(--pu-last10-border);
    `}
  header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    > div:first-child {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
  }
  .round {
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: 28px;
    line-height: 1;
    text-transform: uppercase;
  }
  .theme {
    font-size: 15px;
    opacity: 0.8;
  }
  .awake {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    opacity: 0.85;
  }
  .status {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    text-align: right;
  }
  .mono {
    font-family: var(--lu-font-mono);
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    opacity: 0.85;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    align-items: center;
    margin-top: auto;
  }
  .skip {
    min-height: 44px;
    padding: 0 16px;
    border-radius: 999px;
    border: 1px solid currentColor;
    background: transparent;
    color: inherit;
    font: 600 15px var(--lu-font-body);
  }
  .restActions {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    .hint {
      grid-column: 1 / -1;
      justify-self: center;
    }
    .skip {
      min-height: 46px;
      padding: 0 10px;
    }
    .primary {
      grid-column: 1 / -1;
      min-height: 50px;
      border-color: var(--pu-rest-ink);
      background: var(--pu-rest-ink);
      color: var(--pu-rest-bg);
      font-weight: 700;
      font-size: 16px;
    }
  }
  .skip.danger {
    border-color: #0a0a0b;
    background: #0a0a0b;
    color: #ffffff;
  }
  .confirm {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    text-align: center;
    font: 500 15px var(--lu-font-body);
    strong {
      font-size: 18px;
    }
    div {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      margin-top: 6px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const PhaseLabel = styled.div<{ $phase: EngineView["phase"] }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
  .name {
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: ${({ $phase }) => ($phase === "burst" ? "56px" : $phase === "rest" ? "48px" : "30px")};
    line-height: 0.95;
    text-transform: uppercase;
    color: ${({ $phase }) => ($phase === "work" ? "var(--lu-box-text)" : $phase === "prepare" ? "var(--pu-prep-text)" : "inherit")};
  }
  .sub {
    font-size: 15px;
    opacity: 0.85;
  }
`;

const Timer = styled.div<{ $last10: boolean; $prepare: boolean; $rest: boolean }>`
  text-align: center;
  font-family: var(--lu-font-display);
  font-weight: 700;
  /* Também pela altura: no PWA do iPhone as barras de cima e de baixo comem
     a tela. No descanso, menor, para caberem o próximo round e os botões. */
  font-size: ${({ $rest }) => ($rest ? "min(150px, 40vw, 17vh)" : "min(200px, 52vw, 24vh)")};
  line-height: 0.85;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  ${({ $last10 }) => $last10 && "color: var(--lu-box-text);"}
  ${({ $prepare }) => $prepare && "color: var(--pu-prep-text);"}
`;

const ComboArea = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  .cues {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    line-height: 1.3;
  }
  .drill {
    margin: 0;
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: 44px;
    line-height: 0.95;
    text-transform: uppercase;
  }
  .detail {
    margin: 0;
    font-size: 17px;
    line-height: 1.35;
    opacity: 0.85;
    max-width: 30ch;
  }
  .note {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-width: 32ch;
    padding: 12px 16px;
    border-radius: 16px;
    border: 1.5px dashed currentColor;
    strong {
      font-size: 18px;
      font-weight: 700;
    }
    span {
      font-size: 15px;
      line-height: 1.35;
      opacity: 0.85;
    }
  }
`;

const NextCard = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.35);
  border: 1px solid rgba(10, 10, 11, 0.15);
  color: inherit;
  strong {
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: 28px;
    text-transform: uppercase;
    line-height: 1;
  }
  > span:not(.mono):not(.count) {
    color: #1f3a4d;
    font-size: 15px;
  }
  [data-phase="prepare"] & > span:not(.mono):not(.count) {
    color: var(--lu-text-2);
  }
  [data-phase="prepare"] & {
    background: var(--lu-surface);
    border-color: var(--lu-line);
  }
  .combos {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .count {
    position: absolute;
    right: 16px;
    top: 4px;
    font-family: var(--lu-font-display);
    font-weight: 700;
    font-size: 96px;
    line-height: 1;
  }
`;

const PauseButton = styled.button<{ $phase: EngineView["phase"] }>`
  position: absolute;
  left: 20px;
  right: 20px;
  bottom: calc(28px + env(safe-area-inset-bottom, 0px));
  height: 76px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  border-radius: 22px;
  border: 1.5px solid var(--lu-line-strong);
  background: var(--pu-pause-bg);
  color: inherit;
  ${({ $phase }) =>
    $phase === "rest" &&
    css`
      background: rgba(10, 10, 11, 0.08);
      border-color: rgba(10, 10, 11, 0.35);
    `}
  ${({ $phase }) =>
    $phase === "burst" &&
    css`
      background: rgba(255, 255, 255, 0.14);
      border-color: rgba(255, 255, 255, 0.55);
    `}
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 28px;
  text-transform: uppercase;
  cursor: pointer;
`;

const SoundBanner = styled.button`
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 84px;
  padding: 14px 16px;
  border: 0;
  border-radius: 18px;
  background: var(--pu-pain-accent);
  color: #0a0a0b;
  text-align: left;
  cursor: pointer;
  span {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 15px;
  }
  strong {
    font-family: var(--lu-font-display);
    font-style: italic;
    font-weight: 800;
    font-size: 24px;
    text-transform: uppercase;
    line-height: 1;
  }
`;
