"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import styled from "styled-components";

import { Segmented, Stepper } from "@/components/ui";
import { BackPill, Display, Mono, PuPage, Row, Text, ToggleChip } from "@/components/punchup/ui";
import { useLogGymBoxing } from "@/hooks/usePunchup";
import { todayIso } from "@/lib/formatDate";
import { gymXp } from "@/lib/punchup/plan";
import type { GymBoxingKind, GymProgress } from "@/types/punchup";

import { PrimaryButton } from "../components/common";

const KINDS: Array<{ value: GymBoxingKind; label: string }> = [
  { value: "technique", label: "Técnica" },
  { value: "pads", label: "Manopla" },
  { value: "bag", label: "Saco" },
  { value: "sparring", label: "Sparring" },
  { value: "conditioning", label: "Condicionamento" },
];

/** Registrar boxe na academia (PU_Academia). */
export default function GymBoxingPage() {
  const router = useRouter();
  const save = useLogGymBoxing();
  const [duration, setDuration] = useState(60);
  const [kinds, setKinds] = useState<GymBoxingKind[]>([]);
  const [intense, setIntense] = useState<"yes" | "no">("no");
  const [progress, setProgress] = useState<GymProgress | "">("");
  const [notes, setNotes] = useState("");
  const xp = gymXp(duration, intense === "yes");

  const submit = () =>
    save.mutate(
      {
        date: todayIso(),
        durationMin: duration,
        activities: kinds,
        moreIntense: intense === "yes",
        progress: progress || null,
        ...(notes.trim() && { notes: notes.trim() }),
      },
      {
        onSuccess: (out) => {
          if (out.kind === "done") {
            const ach = out.result.newAchievements.map((a) => a.name).join(", ");
            toast.success(`Boxe na academia registrado · +${out.result.xp} XP${ach ? ` · conquista: ${ach}` : ""}`);
          } else {
            toast.success("Salvo no aparelho: envia quando a conexão voltar.");
          }
          router.push("/punchup");
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Não deu para salvar."),
      },
    );

  return (
    <PuPage>
      <BackPill href="/punchup" label="PunchUp" />
      <div>
        <Mono>Hoje</Mono>
        <Display $size={48}>Boxe na academia</Display>
      </div>
      <Stepper
        label="Duração"
        value={String(duration)}
        unit="min"
        stepLabel="5 minutos"
        onDecrement={() => setDuration((d) => Math.max(5, d - 5))}
        onIncrement={() => setDuration((d) => Math.min(600, d + 5))}
        decrementDisabled={duration <= 5}
      />
      <Field>
        <Mono>O que você fez</Mono>
        <Row $gap={8} $wrap role="group" aria-label="O que você fez">
          {KINDS.map((k) => {
            const on = kinds.includes(k.value);
            return (
              <ToggleChip
                key={k.value}
                $on={on}
                aria-pressed={on}
                onClick={() => setKinds(on ? kinds.filter((x) => x !== k.value) : [...kinds, k.value])}
              >
                {k.label}
              </ToggleChip>
            );
          })}
        </Row>
      </Field>
      <Field>
        <Mono>Mais intenso que o normal?</Mono>
        <Segmented
          ariaLabel="Mais intenso que o normal?"
          options={[
            { value: "yes", label: "Sim" },
            { value: "no", label: "Não" },
          ]}
          value={intense}
          onChange={setIntense}
        />
      </Field>
      <Field>
        <Mono>Sentiu progresso?</Mono>
        <Segmented
          ariaLabel="Sentiu progresso?"
          options={[
            { value: "yes", label: "Sim" },
            { value: "some", label: "Um pouco" },
            { value: "no", label: "Não" },
          ]}
          value={(progress || "none") as GymProgress}
          onChange={setProgress}
        />
      </Field>
      <Field as="label">
        <Mono>Notas</Mono>
        <textarea rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional: o que treinou, o que o professor corrigiu" />
      </Field>
      <XpLine>
        <span>
          Vale <strong>+{xp} XP</strong>
        </span>
        <Text $muted $size={13}>
          Um registro por dia: salvar de novo substitui o de hoje. Conta como dia de boxe.
        </Text>
      </XpLine>
      <PrimaryButton onClick={submit} disabled={save.isPending}>
        {save.isPending ? "Salvando…" : "Salvar registro"}
      </PrimaryButton>
    </PuPage>
  );
}

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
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
`;

const XpLine = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 20px;
  strong {
    color: var(--lu-box-text);
    font-family: var(--lu-font-display);
    font-style: italic;
    font-weight: 800;
    font-size: 28px;
  }
`;
