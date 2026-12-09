"use client";

import Link from "next/link";
import { useState } from "react";
import styled, { keyframes } from "styled-components";

import { BigCheck, Display, Mono, Num, PuCard, Text, TrophyIcon, XpBar } from "@/components/punchup/ui";
import { LEVEL_LABEL } from "@/lib/punchup/plan";
import type { FinishForm as FinishFormValues, PunchupRun } from "@/lib/punchup/run";
import type { AchievementContent, PunchupCompletion, PunchupProgress } from "@/types/punchup";

import { PrimaryButton } from "../components/common";

/** "corda 4, shadow 6" (número do round, a partir de 1). */
function skippedList(run: PunchupRun): string {
  return (run.skippedRounds ?? []).map((s) => `${s.kind === "rope" ? "corda" : "shadow"} ${s.round + 1}`).join(", ");
}

/** Igual ao backend: com round pulado, conta na trilha com 75% dos rounds feitos e sem encerrar antes. */
export const TRACK_DONE_MIN_ROUNDS = 0.75;

function trackNote(run: PunchupRun, planned: number, done: number): string {
  if (run.isTest) return "Prova reprovada: round pulado. Dá para fazer de novo depois.";
  if (run.endedEarly) return "Não conta como feita na trilha (encerrou antes do fim). O XP entra.";
  return planned > 0 && done / planned >= TRACK_DONE_MIN_ROUNDS
    ? "Conta como feita na trilha (75% dos rounds ou mais)."
    : "Não conta como feita na trilha (menos de 75% dos rounds). O XP entra.";
}

/** Fim · feedback (PU_FimForm): resumo, "completei todos os rounds", fôlego, técnica, esforço e nota. */
export function FinishForm({
  run,
  plannedShadowRounds,
  plannedRounds,
  busy,
  onSubmit,
}: {
  run: PunchupRun;
  plannedShadowRounds: number;
  /** Corda + shadow. */
  plannedRounds: number;
  busy: boolean;
  onSubmit: (form: FinishFormValues) => void;
}) {
  const stopped = run.pain?.outcome === "stopped";
  const skipped = run.skippedRounds?.length ?? 0;
  // Treino salvo antes do "pular round" não conta corda: fica o shadow, como antes.
  const roundsDone = run.roundsDone ?? (skipped ? plannedRounds - skipped : undefined);
  const [form, setForm] = useState<FinishFormValues>({
    completedAll: !run.endedEarly && !stopped && !skipped,
    breath: 7,
    technique: 7,
    effort: 7,
    note: "",
  });
  const minutes = Math.round(((run.completedAt ?? Date.now()) - run.startedAt) / 60000);
  const set = <K extends keyof FinishFormValues>(key: K, value: FinishFormValues[K]) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <Wrap>
      <Mono $tone="box">{run.endedEarly ? "Treino encerrado" : "Treino concluído"}</Mono>
      <Display $size={56}>{run.title}</Display>
      <Stats>
        <PuCard $pad={12}>
          <Mono>Duração</Mono>
          <Num>
            {minutes}
            <small> min</small>
          </Num>
        </PuCard>
        <PuCard $pad={12}>
          <Mono>Rounds</Mono>
          <Num>
            {roundsDone ?? run.shadowRoundsDone}
            <small>/{roundsDone !== undefined ? plannedRounds : plannedShadowRounds}</small>
          </Num>
        </PuCard>
        <PuCard $pad={12}>
          <Mono>Trabalho</Mono>
          <Num>
            {Math.floor(run.workSecDone / 60)}
            <small> min</small>
          </Num>
        </PuCard>
      </Stats>
      {run.pain && (
        <Text $muted $size={13}>
          Marcado com {stopped ? "dor (parou o treino)" : "desconforto"}.
        </Text>
      )}
      {skipped > 0 && roundsDone !== undefined && (
        <Text $size={15}>
          <strong>
            {roundsDone} de {plannedRounds} rounds feitos
          </strong>{" "}
          · pulou {skippedList(run)}
        </Text>
      )}
      {skipped > 0 && roundsDone !== undefined && (
        <Text $muted $size={13}>
          {trackNote(run, plannedRounds, roundsDone)}
        </Text>
      )}
      <BigCheck
        checked={form.completedAll}
        onChange={() => !stopped && !skipped && set("completedAll", !form.completedAll)}
        label="Completei todos os rounds"
      >
        <span>Completei todos os rounds</span>
      </BigCheck>
      {(["breath", "technique", "effort"] as const).map((key) => (
        <Slider key={key}>
          <span className="row">
            <label htmlFor={`pu-${key}`}>{key === "breath" ? "Fôlego" : key === "technique" ? "Técnica" : "Esforço"}</label>
            <Num $size={28}>{form[key]}</Num>
          </span>
          <input
            id={`pu-${key}`}
            type="range"
            min={0}
            max={10}
            step={1}
            value={form[key]}
            onChange={(e) => set(key, Number(e.target.value))}
          />
          <span className="scale">
            <span>{key === "effort" ? "leve" : "ruim"}</span>
            <span>{key === "effort" ? "máximo" : "ótimo"}</span>
          </span>
        </Slider>
      ))}
      <label className="note">
        <Mono>Algo para o treinador?</Mono>
        <textarea rows={3} maxLength={1000} value={form.note} onChange={(e) => set("note", e.target.value)} placeholder="Opcional" />
      </label>
      <PrimaryButton onClick={() => onSubmit(form)} disabled={busy}>
        {busy ? "Enviando…" : "Enviar e ver XP"}
      </PrimaryButton>
    </Wrap>
  );
}

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
  .note {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  textarea {
    width: 100%;
    padding: 12px 14px;
    border-radius: 14px;
    border: 1px solid var(--lu-line);
    background: var(--lu-surface);
    color: var(--lu-text);
    font: 15px var(--lu-font-body);
    resize: vertical;
  }
  .lvl {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .muted {
    color: var(--lu-text-2);
    font-size: 13px;
  }
  .ach {
    display: flex;
    gap: 14px;
    align-items: center;
    > span:last-child {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    strong {
      font-size: 20px;
    }
  }
  .medal {
    flex: none;
    width: 56px;
    height: 56px;
    border-radius: 18px;
    background: var(--lu-box);
    color: var(--lu-on-box);
    display: grid;
    place-items: center;
    transform: skewX(-8deg);
    span {
      display: flex;
      transform: skewX(8deg);
    }
  }
`;

const Stats = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  small {
    font-size: 15px;
    color: var(--lu-text-2);
  }
`;

const Slider = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-weight: 600;
  }
  input {
    width: 100%;
    height: 44px;
    accent-color: var(--lu-box);
  }
  .scale {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    color: var(--lu-text-2);
  }
`;

export type FinishResult =
  | { kind: "done"; result: PunchupCompletion }
  | { kind: "queued"; estimate: number; progress: PunchupProgress | undefined };

/** Fim · XP (PU_FimXP): XP ganho, barra do nível com o ganho listrado, conquista nova, dia de boxe. */
export function FinishXp({ outcome, onDone }: { outcome: FinishResult; onDone: () => void }) {
  const done = outcome.kind === "done" ? outcome.result : null;
  const xp = done ? done.xp.total : outcome.kind === "queued" ? outcome.estimate : 0;
  const progress = done ? done.progress : outcome.kind === "queued" ? outcome.progress : undefined;
  const levelUp = done?.levelUp ?? null;
  const achievements: AchievementContent[] = done?.newAchievements ?? [];
  // A barra mostra o nível de antes quando subiu (a prova fica no XP do nível anterior).
  const barValue = progress ? (levelUp ? progress.levelXp : outcome.kind === "queued" ? progress.levelXp + xp : progress.levelXp) : 0;
  return (
    <Wrap>
      <Hero $rays={!!levelUp}>
        {levelUp && <span className="rays" aria-hidden="true" />}
        <span className="xp">+{xp}</span>
        <Mono $tone="text">{outcome.kind === "queued" ? "XP estimado · confirma ao sincronizar" : "XP ganho"}</Mono>
      </Hero>

      {done?.testPassed === true && (
        <PuCard $accent>
          <Mono $tone="box">Prova aprovada</Mono>
          <Display $size={28}>{levelUp?.to ? `Agora: ${LEVEL_LABEL[levelUp.to]}` : "Trilha completa"}</Display>
        </PuCard>
      )}
      {done?.testPassed === false && (
        <PuCard>
          <Mono>Prova</Mono>
          <Text>Ainda não foi desta vez: a prova pede todos os rounds, sem dor, técnica 6 ou mais e fôlego 5 ou mais. Repita quando quiser.</Text>
        </PuCard>
      )}

      {progress && (
        <PuCard>
          <span className="lvl">
            <Mono>Nível {progress.levelLabel}</Mono>
            <span>
              <Num $size={15}>{Math.min(barValue, progress.levelXpTarget)}</Num>
              <span className="muted"> / {progress.levelXpTarget} XP</span>
            </span>
          </span>
          <XpBar value={barValue} target={progress.levelXpTarget} gain={levelUp ? 0 : xp} label={`XP do nível ${progress.levelLabel}`} />
        </PuCard>
      )}

      {achievements.map((a) => (
        <PuCard key={a.id} $accent>
          <span className="ach">
            <span className="medal" aria-hidden="true">
              <span>
                <TrophyIcon size={22} />
              </span>
            </span>
            <span>
              <Mono $tone="box">Nova conquista</Mono>
              <strong>{a.name}</strong>
              <Text $muted $size={13}>
                {a.goal}
              </Text>
            </span>
          </span>
        </PuCard>
      ))}

      <Text $muted $size={13}>
        Dia de boxe marcado no Loadup (conta na meta de boxe da semana e nos avisos com a musculação).
      </Text>
      <PrimaryButton onClick={onDone}>Concluir</PrimaryButton>
      <Link href="/punchup/conquistas" className="inline-link" style={{ justifyContent: "center" }}>
        Ver conquistas
      </Link>
    </Wrap>
  );
}

const spin = keyframes`
  to { transform: rotate(360deg); }
`;

const Hero = styled.div<{ $rays: boolean }>`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 24px 0 8px;
  overflow: hidden;
  .xp {
    position: relative;
    font-family: var(--lu-font-display);
    font-weight: 700;
    font-size: min(200px, 48vw);
    line-height: 0.85;
    color: var(--lu-box-text);
    font-variant-numeric: tabular-nums;
  }
  .rays {
    position: absolute;
    inset: -40%;
    background: repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--lu-box) 28%, transparent) 0 8deg, transparent 8deg 22deg);
    mask: radial-gradient(circle, #000 20%, transparent 62%);
    animation: ${spin} 18s linear infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .rays {
      animation: none;
    }
  }
`;
