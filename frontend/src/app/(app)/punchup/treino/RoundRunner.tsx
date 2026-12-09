"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styled, { css } from "styled-components";

import { Chip, WarnIcon, formatClock } from "@/components/punchup/ui";
import { ComboChips, SegmentBar } from "@/components/punchup/visuals";
import { getPunchupAudio } from "@/lib/punchup/audio";
import {
  buildTimeline,
  elapsedSec,
  EngineView,
  eventsBetween,
  eventsToPlay,
  roundsDoneAt,
  skipStep,
  viewAt,
  workSecAt,
} from "@/lib/punchup/engine";
import type { TemplateMap } from "@/lib/punchup/plan";
import type { PunchupRun } from "@/lib/punchup/run";
import { getPunchupVoice } from "@/lib/punchup/voice";
import type { PunchupSettings, RoundSegment, SessionBlock } from "@/types/punchup";

const PHASE_LABEL = { prepare: "Preparar", work: "Trabalho", burst: "Explosão", rest: "Descanso" } as const;
const SEGMENT_LABEL = { free: "Livre", combo: "Combo", burst: "Explosão", rest: "Descanso" } as const;
/** Quanto tempo a faixa visual de um aviso sonoro fica na tela. */
const FLASH_MS = 2500;

interface Props {
  run: PunchupRun;
  block: SessionBlock;
  templates: TemplateMap;
  settings: Pick<PunchupSettings, "voice" | "voiceEverySec" | "bellVolume">;
  online: boolean;
  wakeLockActive: boolean;
  onPause: () => void;
  onChangeClock: (clock: NonNullable<PunchupRun["clock"]>) => void;
  onBlockDone: (done: { workSec: number; shadowRounds: number }) => void;
}

/**
 * Round em modo distância (SPEC: ler a 2 m). Um quadro a cada ~200 ms lê a
 * hora, calcula a fase pelo endAt e toca os avisos do intervalo; depois de
 * um salto (tela apagada), só o último. Todo som tem equivalente visual.
 */
export function RoundRunner({ run, block, templates, settings, online, wakeLockActive, onPause, onChangeClock, onBlockDone }: Props) {
  const timeline = useMemo(() => buildTimeline(block, templates), [block, templates]);
  const every = settings.voiceEverySec ?? 7;
  const clock = run.clock!;
  const [now, setNow] = useState(() => Date.now());
  const [audioStatus, setAudioStatus] = useState(() => getPunchupAudio().status());
  const [flash, setFlash] = useState<{ text: string; until: number } | null>(null);
  const prevT = useRef<number | null>(null);
  const finished = useRef(false);
  const audio = getPunchupAudio();
  const voice = getPunchupVoice();

  useEffect(() => audio.setVolume(settings.bellVolume ?? 0.8), [audio, settings.bellVolume]);

  const t = elapsedSec(clock, now);
  const view = viewAt(timeline, t, every);

  const tick = useCallback(() => {
    const current = Date.now();
    setNow(current);
    setAudioStatus(audio.status());
    const time = elapsedSec(clock, current);
    const from = prevT.current ?? time;
    prevT.current = time;
    const events = eventsToPlay(eventsBetween(timeline, from, time, every), time - from);
    for (const e of events) {
      if (e.type === "combo") {
        if (settings.voice && e.combo) voice.sayCombo(e.combo);
        continue;
      }
      if (e.type === "blockDone") {
        if (!finished.current) {
          finished.current = true;
          onBlockDone({
            workSec: workSecAt(timeline, timeline.totalSec),
            shadowRounds: block.kind === "shadow" ? roundsDoneAt(timeline, timeline.totalSec) : 0,
          });
        }
        continue;
      }
      audio.play(e.type, { n: e.n });
      if (e.type === "segment") setFlash({ text: "Troca de segmento · bipe duplo agudo", until: current + FLASH_MS });
      if (e.type === "bell") setFlash({ text: "Sino · round valendo", until: current + FLASH_MS });
    }
  }, [audio, voice, clock, timeline, every, settings.voice, onBlockDone, block.kind]);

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
        <div>
          <span className="round">
            Round {Math.min((step?.roundIndex ?? 0) + 1, timeline.rounds.length)}/{timeline.rounds.length}
          </span>
          <span className="theme">{step?.roundTitle}</span>
        </div>
        <div className="status">
          {wakeLockActive && <span className="mono">Tela acesa</span>}
          {!online && <span className="mono">Sem internet · salvo no aparelho</span>}
        </div>
      </header>

      <PhaseLabel $big={view.phase === "burst"}>
        {view.phase === "work" && step?.segment ? SEGMENT_LABEL[step.segment.type] : PHASE_LABEL[view.phase]}
      </PhaseLabel>

      <Timer $last10={view.last10} aria-live="off" aria-label={`Faltam ${formatClock(view.clockSec)}`}>
        {view.phase === "prepare" ? view.clockSec : formatClock(view.clockSec)}
      </Timer>

      {roundSegments && <SegmentBar segments={roundSegments} progress={view.roundProgress} ink={view.phase === "burst" ? "#FFFFFF" : "var(--lu-text)"} />}

      <Body view={view} every={every} voiceOn={settings.voice} nextRoundSegments={nextRoundSegments} />

      <div className="chips">
        {view.phase === "prepare" && (
          <>
            <span className="hint">Celular no chão, a uns 2 m</span>
            <Chip $tone="ink">Sino abre o round</Chip>
          </>
        )}
        {view.last10 && <Chip $tone="ink">Tac · tac · 10 s finais</Chip>}
        {showFlash && !view.last10 && <Chip $tone="ink">{showFlash}</Chip>}
        {view.phase === "rest" && step?.kind === "rest" && (
          <>
            <Chip $tone="ink">Bipes em 3 · 2 · 1</Chip>
            <button type="button" className="skip" onClick={() => onChangeClock(skipStep(clock, timeline, Date.now()))}>
              Pular descanso
            </button>
          </>
        )}
      </div>

      <PauseButton type="button" onClick={onPause}>
        Pausar · senti dor
      </PauseButton>
    </Screen>
  );
}

function Body({ view, every, voiceOn, nextRoundSegments }: { view: EngineView; every: number; voiceOn: boolean; nextRoundSegments?: RoundSegment[] }) {
  const step = view.step;
  if (!step) return null;
  if (step.kind === "rest" || step.kind === "prepare") {
    return (
      <NextCard>
        <span className="mono">{step.kind === "rest" ? "Próximo round" : "Primeiro round"}</span>
        <strong>{step.roundTitle}</strong>
        <span>{step.cues}</span>
        {step.combos.length > 0 && (
          <div className="combos">
            {step.combos.map((c) => (
              <ComboChips key={c} combo={c} />
            ))}
          </div>
        )}
        {nextRoundSegments && <SegmentBar segments={nextRoundSegments} height={10} ink="#0A0A0B" />}
        {step.kind === "rest" && view.clockSec <= 3 && <span className="count">{view.clockSec}</span>}
      </NextCard>
    );
  }
  if (view.combo) {
    return (
      <ComboArea>
        <ComboChips combo={view.combo} size="lg" inverted={view.phase === "burst"} />
        {view.nextComboInSec !== null && (
          <span className="mono">
            {voiceOn ? "Voz chama o próximo" : "Próximo combo"} em {view.nextComboInSec} s
          </span>
        )}
      </ComboArea>
    );
  }
  return (
    <ComboArea>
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
    flex-direction: column;
    gap: 10px;
    align-items: flex-start;
    margin-top: auto;
  }
  .hint {
    font-size: 20px;
    font-weight: 600;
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
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const PhaseLabel = styled.div<{ $big: boolean }>`
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: ${({ $big }) => ($big ? "56px" : "28px")};
  line-height: 0.95;
  text-transform: uppercase;
`;

const Timer = styled.div<{ $last10: boolean }>`
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: min(200px, 52vw);
  line-height: 0.85;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  ${({ $last10 }) => $last10 && "color: var(--lu-box-text);"}
`;

const ComboArea = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  .cues {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    line-height: 1.3;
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

const PauseButton = styled.button`
  position: absolute;
  left: 20px;
  right: 20px;
  bottom: calc(28px + env(safe-area-inset-bottom, 0px));
  height: 76px;
  border-radius: 22px;
  border: 2px solid currentColor;
  background: rgba(0, 0, 0, 0.18);
  color: inherit;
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
