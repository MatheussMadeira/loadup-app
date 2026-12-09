"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import styled from "styled-components";

import { Stepper } from "@/components/ui";
import { BackPill, Chip, Display, Mono, PuCard, PuPage, Row, Text, ToggleChip, formatClock } from "@/components/punchup/ui";
import { SegmentBar } from "@/components/punchup/visuals";
import { usePunchupContent, useSaveRoundTemplate } from "@/hooks/usePunchup";
import { applyTemplateToRounds, EDITOR_PRESETS, editorTemplateId, templateMap } from "@/lib/punchup/plan";
import type { RoundSegment, SegmentType } from "@/types/punchup";

import { LoadingState, OfflineEmpty, PrimaryButton, SecondaryButton } from "../components/common";

const TYPES: Array<{ value: SegmentType; label: string }> = [
  { value: "free", label: "Livre" },
  { value: "footwork", label: "Footwork" },
  { value: "defense", label: "Defesa" },
  { value: "combo", label: "Combo" },
  { value: "burst", label: "Explosão" },
  { value: "rest", label: "Descanso" },
  // P5 (treinador): instrução fixa na tela e golpes livres com uma mão só.
  { value: "instruction", label: "Instrução" },
  { value: "lead", label: "Mão da frente" },
  { value: "rear", label: "Mão de trás" },
];

const INSTRUCTION_TYPES = new Set<SegmentType>(["instruction", "lead", "rear"]);
const INSTRUCTION_PLACEHOLDER: Partial<Record<SegmentType, string>> = {
  instruction: "Ex.: Mãos para trás, gira o tronco",
  lead: "Só a mão da frente",
  rear: "Só a mão de trás",
};
const DEFAULT_REMINDER = { speech: "guarda alta", everySec: 20 };

export default function RoundEditorPage() {
  return (
    <Suspense fallback={null}>
      <Editor />
    </Suspense>
  );
}

/** Editor de round (PU_Editor): modelos prontos, segmentos, a que rounds vale e o descanso. */
function Editor() {
  const router = useRouter();
  const params = useSearchParams();
  const slug = params?.get("slug") ?? "";
  const content = usePunchupContent();
  const save = useSaveRoundTemplate();
  const session = content.data?.sessions.find((s) => s.slug === slug);
  const blockIndex = Number(params?.get("block") ?? session?.blocks.findIndex((b) => b.kind === "shadow") ?? -1);
  const block = session?.blocks[blockIndex];
  const rounds = block?.rounds ?? [];
  const templates = useMemo(() => templateMap(content.data?.templates ?? []), [content.data]);

  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(0);
  const [segments, setSegments] = useState<RoundSegment[] | null>(null);
  const [rest, setRest] = useState(60);
  const base = rounds[from] ? templates.get(rounds[from].templateId) : undefined;

  useEffect(() => {
    if (base && segments === null) {
      setSegments(base.segments.map((s) => ({ ...s })));
      setRest(base.restBetweenRoundsSec);
      setTo(Math.max(0, rounds.length - 1));
    }
  }, [base, segments, rounds.length]);

  if (!content.data) {
    return (
      <PuPage $nav={false}>
        <BackPill label="Voltar" />
        {content.isError ? <OfflineEmpty /> : <LoadingState />}
      </PuPage>
    );
  }
  if (!session || !block || !rounds.length || !segments) {
    return (
      <PuPage $nav={false}>
        <BackPill label="Voltar" />
        <PuCard $dashed>
          <Text>Escolha uma sessão com rounds para editar.</Text>
        </PuCard>
      </PuPage>
    );
  }

  const total = segments.reduce((s, x) => s + x.durationSec, 0);
  const invalid = segmentProblem(segments);
  const editedBy = base?.updatedBy;
  const set = (i: number, patch: Partial<RoundSegment>) => setSegments(segments.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  const submit = () => {
    const templateId = editorTemplateId(session.slug, from, to);
    save.mutate(
      {
        templateId,
        template: { name: `${session.title} · rounds ${from + 1}–${to + 1}`, segments, restBetweenRoundsSec: rest },
        slug: session.slug,
        blocks: applyTemplateToRounds(session.blocks, blockIndex, from, to, templateId),
      },
      {
        onSuccess: () => {
          toast.success("Round salvo.");
          router.back();
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Não deu para salvar (precisa de internet)."),
      },
    );
  };

  return (
    <PuPage $nav={false}>
      <BackPill label="Voltar" />
      <div>
        <Mono>
          {session.title} · {block.title}
        </Mono>
        <Display $size={48}>Editor de round</Display>
      </div>
      {editedBy && (
        <Chip $tone="box">
          {editedBy.via === "claude" ? "Treinador" : "Você"} ·{" "}
          {new Date(editedBy.at).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}
        </Chip>
      )}

      <Row $gap={8} $wrap role="group" aria-label="Modelos prontos">
        {EDITOR_PRESETS.map((p) => (
          <ToggleChip
            key={p.id}
            $on={false}
            onClick={() => {
              setSegments(p.segments.map((s) => ({ ...s })));
              setRest(p.rest);
            }}
          >
            {p.label}
          </ToggleChip>
        ))}
      </Row>

      <PuCard>
        <Row $between>
          <Mono>Prévia</Mono>
          <Mono $tone="text">{formatClock(total)}</Mono>
        </Row>
        <SegmentBar segments={segments} height={20} />
        {total > 600 && <Text $size={13}>O round passa de 10 min: diminua algum segmento.</Text>}
      </PuCard>

      {segments.map((s, i) => (
        <PuCard key={i}>
          <Row $between>
            <Mono>Segmento {i + 1}</Mono>
            {segments.length > 1 && (
              <button type="button" className="inline-link" style={{ background: "none", border: 0, padding: 0 }} onClick={() => setSegments(segments.filter((_, k) => k !== i))}>
                Remover
              </button>
            )}
          </Row>
          <Row $gap={6} $wrap role="radiogroup" aria-label={`Tipo do segmento ${i + 1}`}>
            {TYPES.map((t) => (
              <ToggleChip key={t.value} role="radio" aria-checked={s.type === t.value} $on={s.type === t.value} onClick={() => set(i, changeType(s, t.value))}>
                {t.label}
              </ToggleChip>
            ))}
          </Row>
          <Stepper
            compact
            label="Duração"
            value={formatClock(s.durationSec)}
            stepLabel="5 segundos"
            onDecrement={() => set(i, { durationSec: Math.max(5, s.durationSec - 5) })}
            onIncrement={() => set(i, { durationSec: Math.min(600, s.durationSec + 5) })}
            decrementDisabled={s.durationSec <= 5}
          />
          {INSTRUCTION_TYPES.has(s.type) && (
            <Fields>
              <label>
                <Mono>Instrução na tela{s.type === "instruction" ? "" : " (opcional)"}</Mono>
                <input
                  type="text"
                  maxLength={60}
                  value={s.text ?? ""}
                  placeholder={INSTRUCTION_PLACEHOLDER[s.type]}
                  onChange={(e) => set(i, { text: e.target.value || undefined })}
                />
              </label>
              <label>
                <Mono>Voz no início (opcional)</Mono>
                <input
                  type="text"
                  maxLength={40}
                  value={s.speech ?? ""}
                  placeholder="Igual à instrução"
                  onChange={(e) => set(i, { speech: e.target.value || undefined })}
                />
              </label>
            </Fields>
          )}
          <Row $between>
            <Mono>Lembrete por voz</Mono>
            <ToggleChip
              role="switch"
              aria-checked={!!s.reminder}
              $on={!!s.reminder}
              onClick={() => set(i, { reminder: s.reminder ? undefined : { ...DEFAULT_REMINDER } })}
            >
              {s.reminder ? "Ligado" : "Desligado"}
            </ToggleChip>
          </Row>
          {s.reminder && (
            <Fields>
              <label>
                <Mono>A voz lembra</Mono>
                <input
                  type="text"
                  maxLength={40}
                  value={s.reminder.speech}
                  onChange={(e) => set(i, { reminder: { ...s.reminder!, speech: e.target.value } })}
                />
              </label>
              <Stepper
                compact
                label="A cada"
                value={`${s.reminder.everySec} s`}
                stepLabel="5 segundos"
                onDecrement={() => set(i, { reminder: { ...s.reminder!, everySec: Math.max(10, s.reminder!.everySec - 5) } })}
                onIncrement={() => set(i, { reminder: { ...s.reminder!, everySec: Math.min(120, s.reminder!.everySec + 5) } })}
                decrementDisabled={s.reminder.everySec <= 10}
              />
            </Fields>
          )}
          <Row $between>
            <Mono>Intensidade</Mono>
            <Bars role="radiogroup" aria-label={`Intensidade do segmento ${i + 1}`}>
              {([1, 2, 3] as const).map((n) => (
                <button key={n} type="button" role="radio" aria-checked={s.intensity === n} aria-label={n === 1 ? "Leve" : n === 2 ? "Moderada" : "Forte"} className={n <= s.intensity ? "on" : ""} style={{ height: 12 + n * 8 }} onClick={() => set(i, { intensity: n })} />
              ))}
            </Bars>
          </Row>
        </PuCard>
      ))}

      <SecondaryButton
        onClick={() => setSegments([...segments, { type: "combo", durationSec: 30, intensity: 2 }])}
        disabled={segments.length >= 30}
      >
        + Adicionar segmento
      </SecondaryButton>

      <PuCard>
        <Mono>
          Vale para os rounds {from + 1} a {to + 1}
        </Mono>
        <Row $gap={6} $wrap>
          {rounds.map((r, k) => {
            const on = k >= from && k <= to;
            return (
              <ToggleChip
                key={k}
                $on={on}
                aria-pressed={on}
                aria-label={`Round ${k + 1}: ${r.title}`}
                onClick={() => {
                  if (k < from) setFrom(k);
                  else if (k > to) setTo(k);
                  else if (k === from && from < to) setFrom(k + 1);
                  else if (k === to && to > from) setTo(k - 1);
                }}
              >
                {k + 1}
              </ToggleChip>
            );
          })}
        </Row>
        <Stepper
          compact
          label="Descanso entre rounds"
          value={formatClock(rest)}
          stepLabel="15 segundos"
          onDecrement={() => setRest(Math.max(0, rest - 15))}
          onIncrement={() => setRest(Math.min(600, rest + 15))}
          decrementDisabled={rest <= 0}
        />
      </PuCard>

      {invalid && <Text $size={13}>{invalid}</Text>}
      <PrimaryButton onClick={submit} disabled={save.isPending || total > 600 || !!invalid}>
        {save.isPending ? "Salvando…" : "Salvar round"}
      </PrimaryButton>
      <Text $muted $size={13}>
        Os combos de cada round continuam os mesmos. O treinador também ajusta pelo Claude.
      </Text>
    </PuPage>
  );
}

/** Trocar de/para instrução limpa o texto e a voz (não sobra instrução num segmento de combo). */
function changeType(s: RoundSegment, type: SegmentType): Partial<RoundSegment> {
  if (INSTRUCTION_TYPES.has(s.type) === INSTRUCTION_TYPES.has(type)) return { type };
  return { type, text: undefined, speech: undefined, detail: undefined };
}

/** O que impede salvar (mesmas regras do servidor). */
function segmentProblem(segments: RoundSegment[]): string | null {
  const i = segments.findIndex((s) => s.type === "instruction" && !s.text?.trim());
  if (i >= 0) return `Segmento ${i + 1}: escreva a instrução que aparece na tela.`;
  const r = segments.findIndex((s) => s.reminder && !s.reminder.speech.trim());
  if (r >= 0) return `Segmento ${r + 1}: escreva o que a voz lembra.`;
  return null;
}

const Fields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  input {
    width: 100%;
    min-height: 48px;
    padding: 0 14px;
    border-radius: 14px;
    border: 1px solid var(--lu-line);
    background: var(--lu-surface);
    color: var(--lu-text);
    font: 16px var(--lu-font-body);
  }
`;

const Bars = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 6px;
  button {
    width: 22px;
    border: 0;
    border-radius: 4px;
    background: var(--lu-line-strong);
    cursor: pointer;
    min-height: 20px;
  }
  .on {
    background: var(--lu-box);
  }
`;
