"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styled from "styled-components";

import { Segmented, Stepper } from "@/components/ui";
import { BackPill, Display, Mono, PuCard, PuPage, Row, Text, ToggleChip } from "@/components/punchup/ui";
import { useProgram, useWorkouts } from "@/hooks/useProgram";
import { usePunchupContent, usePunchupProgress, useUpdatePunchupSettings } from "@/hooks/usePunchup";
import { getPunchupAudio } from "@/lib/punchup/audio";
import { DEFAULT_CADENCE } from "@/lib/punchup/calls";
import { LEVEL_LABEL } from "@/lib/punchup/plan";
import { CALL_RATE_OPTIONS, clampCallRate, getPunchupVoice } from "@/lib/punchup/voice";
import { comboSpeech } from "@/lib/punchup/combo";
import type { PunchupEquipment, PunchupLevel } from "@/types/punchup";

import { LoadingState, OfflineEmpty } from "../components/common";

/** Cadência das chamadas (P4): a do nível (treinador ou padrão) ou uma faixa fixa. */
const CADENCE_OPTIONS: Array<{ value: string; label: string; min: number | null; max: number | null }> = [
  { value: "level", label: "Nível", min: null, max: null },
  { value: "2-3", label: "2–3 s", min: 2, max: 3 },
  { value: "3-4", label: "3–4 s", min: 3, max: 4 },
  { value: "4-5", label: "4–5 s", min: 4, max: 5 },
  { value: "5-6", label: "5–6 s", min: 5, max: 6 },
];

/** Opção mais próxima da velocidade salva (o MCP ou outro app podem gravar valores entre as opções). */
function rateValue(rate?: number): string {
  const r = clampCallRate(rate);
  const near = CALL_RATE_OPTIONS.reduce((best, o) => (Math.abs(o.value - r) < Math.abs(best.value - r) ? o : best));
  return String(near.value);
}

function cadenceValue(min?: number | null, max?: number | null): string {
  if (typeof min !== "number" || typeof max !== "number") return "level";
  return CADENCE_OPTIONS.find((o) => o.min === min && o.max === max)?.value ?? "level";
}

/** Configurações do PunchUp (PU_Config). Entra pelo Perfil e pela engrenagem do Hub. */
export default function PunchupSettingsPage() {
  const progress = usePunchupProgress();
  const content = usePunchupContent();
  const update = useUpdatePunchupSettings();
  const program = useProgram();
  const workouts = useWorkouts(!!program.data?.active);
  const [hasPt, setHasPt] = useState(true);
  const [confirmLevel, setConfirmLevel] = useState<PunchupLevel | null>(null);

  useEffect(() => {
    const check = () => setHasPt(getPunchupVoice().hasPortuguese());
    check();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.addEventListener?.("voiceschanged", check);
      return () => window.speechSynthesis.removeEventListener?.("voiceschanged", check);
    }
  }, []);

  const p = progress.data;
  if (!p) {
    return (
      <PuPage>
        <BackPill label="Voltar" />
        {progress.isError ? <OfflineEmpty /> : <LoadingState />}
      </PuPage>
    );
  }
  const s = p.settings;
  const save = update.mutate;
  const eq = s.equipment ?? [];
  const toggleEq = (item: PunchupEquipment) => save({ equipment: eq.includes(item) ? eq.filter((e) => e !== item) : [...eq, item] });
  const heavy = s.heavyLegWorkoutIds ?? [];
  const levelCadence = content.data?.cadence?.[p.level] ?? DEFAULT_CADENCE[p.level];

  return (
    <PuPage>
      <BackPill label="Voltar" />
      <Display $size={48}>Configurações</Display>

      <Section>
        <Mono>Voz dos combos</Mono>
        <SwitchRow>
          <span>Chamar os combos em voz alta</span>
          <button type="button" role="switch" aria-checked={s.voice} aria-label="Voz dos combos" className={s.voice ? "on" : ""} onClick={() => save({ voice: !s.voice })}>
            <span />
          </button>
        </SwitchRow>
        {!hasPt && <Text $muted $size={13}>Sem voz em português neste aparelho: o combo aparece na tela do mesmo jeito.</Text>}
        <Row $between>
          <Mono>Velocidade da voz</Mono>
          <button
            type="button"
            className="inline-link"
            style={{ background: "none", border: 0, padding: 0 }}
            onClick={() => {
              const voice = getPunchupVoice();
              voice.setCallRate(s.voiceRate);
              voice.sayCall(comboSpeech("1-2-3-2", s.stance ?? "orthodox"));
            }}
          >
            Ouvir exemplo
          </button>
        </Row>
        <Segmented
          ariaLabel="Velocidade da voz"
          options={CALL_RATE_OPTIONS.map((o) => ({ value: String(o.value), label: o.label }))}
          value={rateValue(s.voiceRate)}
          onChange={(v) => {
            const rate = Number(v);
            save({ voiceRate: rate });
            const voice = getPunchupVoice();
            voice.setCallRate(rate);
            voice.sayCall(comboSpeech("1-2-3-2", s.stance ?? "orthodox"));
          }}
        />
        <Text $muted $size={13}>Mais devagar também espaça um pouco as chamadas, para uma não atropelar a outra.</Text>
        <Mono>Cadência das chamadas</Mono>
        <Segmented
          ariaLabel="Cadência das chamadas"
          options={CADENCE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          value={cadenceValue(s.cadenceMinSec, s.cadenceMaxSec)}
          onChange={(v) => {
            const o = CADENCE_OPTIONS.find((x) => x.value === v)!;
            save({ cadenceMinSec: o.min, cadenceMaxSec: o.max });
          }}
        />
        <Text $muted $size={13}>
          Uma chamada a cada {levelCadence.minSec}–{levelCadence.maxSec} s no nível {LEVEL_LABEL[p.level]}
          {cadenceValue(s.cadenceMinSec, s.cadenceMaxSec) === "level" ? "" : ", mas você escolheu outra"}. Combos longos ganham mais tempo.
        </Text>
      </Section>

      <Section>
        <Row $between>
          <Mono>Volume do sino</Mono>
          <button
            type="button"
            className="inline-link"
            style={{ background: "none", border: 0, padding: 0 }}
            onClick={() => {
              const audio = getPunchupAudio();
              audio.setVolume(s.bellVolume ?? 0.8);
              void audio.unlock().then(() => audio.play("bell"));
            }}
          >
            Testar o sino
          </button>
        </Row>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          aria-label="Volume do sino"
          defaultValue={Math.round((s.bellVolume ?? 0.8) * 100)}
          onChange={(e) => getPunchupAudio().setVolume(Number(e.target.value) / 100)}
          onPointerUp={(e) => save({ bellVolume: Number((e.target as HTMLInputElement).value) / 100 })}
          onKeyUp={(e) => save({ bellVolume: Number((e.target as HTMLInputElement).value) / 100 })}
        />
      </Section>

      <Section>
        <Mono>Guarda</Mono>
        <Segmented
          ariaLabel="Guarda"
          options={[
            { value: "orthodox", label: "Destro" },
            { value: "southpaw", label: "Canhoto" },
          ]}
          value={s.stance ?? "orthodox"}
          onChange={(v) => save({ stance: v })}
        />
        <Text $muted $size={13}>Canhoto espelha os diagramas do glossário.</Text>
      </Section>

      <Section>
        <Mono>Equipamento padrão</Mono>
        <Row $gap={8} $wrap>
          <ToggleChip $on={eq.includes("rope")} aria-pressed={eq.includes("rope")} onClick={() => toggleEq("rope")}>
            Corda
          </ToggleChip>
          <ToggleChip $on={eq.includes("dumbbell")} aria-pressed={eq.includes("dumbbell")} onClick={() => toggleEq("dumbbell")}>
            Halter
          </ToggleChip>
          <ToggleChip $on={eq.length === 0} aria-pressed={eq.length === 0} onClick={() => save({ equipment: [] })}>
            Nada
          </ToggleChip>
        </Row>
      </Section>

      <Stepper
        label="Meta de boxe na semana"
        value={String(s.weeklyBoxingTarget ?? 3)}
        unit="dias"
        stepLabel="1 dia"
        onDecrement={() => save({ weeklyBoxingTarget: Math.max(1, (s.weeklyBoxingTarget ?? 3) - 1) })}
        onIncrement={() => save({ weeklyBoxingTarget: Math.min(7, (s.weeklyBoxingTarget ?? 3) + 1) })}
        decrementDisabled={(s.weeklyBoxingTarget ?? 3) <= 1}
      />
      <Text $muted $size={13} style={{ marginTop: -12 }}>
        Soma academia e PunchUp. Separada da meta de força.
      </Text>

      {program.data?.active && (
        <Section>
          <Mono>Treinos de perna pesada</Mono>
          <Text $muted $size={13}>
            Usados no aviso da véspera. Sem marcar nenhum, valem os que têm exercício principal de perna ou glúteo.
          </Text>
          <Row $gap={8} $wrap>
            {(workouts.data ?? []).map((w) => {
              const on = heavy.includes(w._id);
              return (
                <ToggleChip
                  key={w._id}
                  $on={on}
                  aria-pressed={on}
                  onClick={() => save({ heavyLegWorkoutIds: on ? heavy.filter((id) => id !== w._id) : [...heavy, w._id] })}
                >
                  {w.label ?? w.name}
                </ToggleChip>
              );
            })}
          </Row>
        </Section>
      )}

      <Section>
        <Mono>Golpes além do 6</Mono>
        {content.data?.extraPunches.length ? (
          content.data.extraPunches.map((x) => (
            <Text key={x.number}>
              <strong>{x.number}</strong> · {x.name}
            </Text>
          ))
        ) : (
          <Text $muted $size={13}>Nenhum ainda. Quem define é o treinador (pelo Claude); aparecem aqui e no glossário.</Text>
        )}
      </Section>

      <PuCard>
        <Mono>Nível</Mono>
        <Segmented
          ariaLabel="Nível"
          options={(["beginner", "intermediate", "advanced"] as const).map((l) => ({ value: l, label: LEVEL_LABEL[l] }))}
          value={confirmLevel ?? p.level}
          onChange={(l) => setConfirmLevel(l === p.level ? null : l)}
        />
        {confirmLevel && (
          <>
            <Text $size={13}>Mudar para {LEVEL_LABEL[confirmLevel]} recomeça o XP do nível. O nível nunca muda sozinho para baixo.</Text>
            <Row>
              <ToggleChip
                $on
                onClick={() => {
                  save({ level: confirmLevel });
                  setConfirmLevel(null);
                }}
              >
                Mudar nível
              </ToggleChip>
              <ToggleChip $on={false} onClick={() => setConfirmLevel(null)}>
                Cancelar
              </ToggleChip>
            </Row>
          </>
        )}
      </PuCard>

      <Link href="/punchup/primeiros-passos" className="inline-link">
        Ver os primeiros passos de novo ›
      </Link>
    </PuPage>
  );
}

const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
  input[type="range"] {
    width: 100%;
    height: 44px;
    accent-color: var(--lu-box);
  }
`;

const SwitchRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 52px;
  font-size: 15px;
  button {
    flex: none;
    width: 56px;
    height: 32px;
    padding: 3px;
    border-radius: 999px;
    border: 0;
    background: var(--lu-line-strong);
    cursor: pointer;
    transition: background var(--lu-dur-tap) var(--lu-ease);
    span {
      display: block;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: #fff;
      transition: transform var(--lu-dur-tap) var(--lu-ease);
    }
  }
  button.on {
    background: var(--lu-box);
    span {
      transform: translateX(24px);
    }
  }
`;
