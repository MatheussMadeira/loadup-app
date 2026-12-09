"use client";

import { Suspense, useId, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueries } from "@tanstack/react-query";
import { toast } from "sonner";

import ShareSheet from "./components/ShareSheet";
import type { ShareCardExercise } from "./components/WorkoutShareCard";
import * as S from "./styles";

import { Button, Eyebrow, GlassSheet, Skeleton } from "@/components/ui";
import { CountUp } from "@/components/motion/CountUp";
import { useProgramNext, useWorkouts } from "@/hooks/useProgram";
import { useRateSession, useTodaySession } from "@/hooks/useSession";
import { useTrainingSheet } from "@/hooks/useTrainingSheet";
import {
  CheckInState,
  completedDateLabel,
  completedPageMode,
  durationMinutes,
  findNewRecord,
  ratingsToSend,
  rirSummary,
  workSetCount,
} from "@/lib/completedView";
import { loggedSummary } from "@/lib/execution";
import { recordVolume, workoutTitle } from "@/lib/program";
import { isWorkSet, seriesLabel } from "@/lib/seriesTypes";
import { insightsService } from "@/services/insightsService";
import type { LoggedSet } from "@/types";

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
/** Recorde: no máximo tantos exercícios consultados (um GET cada). */
const MAX_PROGRESS_LOOKUPS = 10;

export default function CompletedWorkoutPageRoute() {
  return (
    <Suspense fallback={null}>
      <CompletedWorkoutPage />
    </Suspense>
  );
}

function CompletedWorkoutPage() {
  const router = useRouter();
  const session = useTodaySession();
  const data = session.data;
  const isProgram = !!data?.workoutId;
  // "Ver o resumo" (Início): treino já finalizado, modo leitura.
  const review = useSearchParams()?.get("resumo") === "1";
  const mode = completedPageMode({ review, isProgram, ratings: data?.ratings });

  const sheet = useTrainingSheet();
  const workouts = useWorkouts(isProgram);
  const next = useProgramNext(isProgram);
  const rate = useRateSession(data?._id ?? "");

  const now = useMemo(() => new Date(), []);
  const todayDay = DAYS[now.getDay()];
  const records = useMemo(() => data?.records ?? [], [data?.records]);

  // Programa: "Treino B"; ficha semanal: o dia ("Terça concluído" soa mal,
  // então fica "Treino" com o dia no eyebrow).
  const title = data?.workoutName ? workoutTitle(data.workoutName) : "Treino";
  const minutes = durationMinutes(data?.activeSeconds);
  const workSets = workSetCount(records);
  const rir = rirSummary(records, data?.program);

  // Exercícios do treino com id no catálogo, para achar recorde no /progress.
  const exerciseIds = useMemo(() => {
    if (!isProgram) return [] as Array<{ id: string; name: string }>;
    const workout = workouts.data?.find((w) => w._id === data?.workoutId);
    const names = new Set(records.filter((r) => r.weight !== undefined).map((r) => r.exerciseName));
    return (workout?.exercises ?? [])
      .filter((e) => e.exerciseId && names.has(e.name))
      .map((e) => ({ id: e.exerciseId as string, name: e.name }))
      .slice(0, MAX_PROGRESS_LOOKUPS);
  }, [isProgram, workouts.data, data?.workoutId, records]);

  const progress = useQueries({
    queries: exerciseIds.map(({ id }) => ({
      queryKey: ["progress", id],
      queryFn: () => insightsService.getProgress(id),
      staleTime: 0,
    })),
  });
  const newRecord = useMemo(() => {
    if (!data?._id) return null;
    const loaded = progress
      .map((q, i) => (q.data ? { exerciseName: exerciseIds[i].name, sessions: q.data.sessions } : null))
      .filter((p): p is NonNullable<typeof p> => p !== null);
    return findNewRecord(data._id, loaded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?._id, exerciseIds, progress.map((q) => q.dataUpdatedAt).join(",")]);

  // Check-in: notas só contam depois de mexidas; o boxe vem marcado se o
  // boxe de hoje já foi registrado.
  const boxingToday = next.data?.warnings.some((w) => w.code === "boxing_today") ?? false;
  // Voltando ao resumo depois (Início → "Ver resumo"), as notas já dadas vêm preenchidas.
  const [checkIn, setCheckIn] = useState<Ratings>(() => ({
    effort: data?.ratings?.effort ?? null,
    sleep: data?.ratings?.sleep ?? null,
    boxing: data?.ratings?.boxing ?? null,
  }));
  const [boxingChoice, setBoxingChoice] = useState<boolean | null>(
    typeof data?.ratings?.boxing === "number" ? true : null,
  );
  const hadBoxing = boxingChoice ?? boxingToday;

  const [showSets, setShowSets] = useState(false);
  const [showShare, setShowShare] = useState(false);

  const finish = async () => {
    const ratings = ratingsToSend({ ...checkIn, hadBoxing });
    if (mode.showCheckIn && data?._id && Object.keys(ratings).length) {
      try {
        const outcome = await rate.mutateAsync(ratings);
        if (outcome === "queued") toast.info("Sem conexão: as notas vão quando a conexão voltar.", { id: "ratings-queued" });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não deu para salvar as notas.");
        return;
      }
    }
    router.push("/home");
  };

  const groups = useMemo(() => groupByExercise(records), [records]);
  const share = useShareData(records, groups, sheet.data?.days.find((d) => d.dayOfWeek === todayDay)?.exercises);
  const dateLabel = completedDateLabel(now);

  if (session.isLoading) {
    return (
      <S.Page>
        <S.Content>
          <Skeleton $h={120} />
          <Skeleton $h={80} />
          <Skeleton $h={260} />
        </S.Content>
      </S.Page>
    );
  }

  return (
    <S.Page>
      <S.Glow aria-hidden="true" />
      <S.Content>
        <S.Hero>
          <Eyebrow $tone="brand">{dateLabel}</Eyebrow>
          <S.HeroTitle>
            {title}
            <br />
            concluído
          </S.HeroTitle>
        </S.Hero>

        <S.Stats>
          <S.Stat>
            <S.StatValue>
              {minutes === null ? "—" : <CountUp value={minutes} from={0} />}
              {minutes !== null && <S.StatUnit> min</S.StatUnit>}
            </S.StatValue>
            <S.StatLabel>duração</S.StatLabel>
          </S.Stat>
          <S.Stat>
            <S.StatValue>
              <CountUp value={workSets} from={0} />
            </S.StatValue>
            <S.StatLabel>{workSets === 1 ? "série de trabalho" : "séries de trabalho"}</S.StatLabel>
          </S.Stat>
          <S.Stat>
            <S.StatValue>{rir ? `RIR ${rir.value}` : "—"}</S.StatValue>
            <S.StatLabel $tone={rir?.tone}>{rir ? rir.caption : "RIR não anotado"}</S.StatLabel>
          </S.Stat>
        </S.Stats>

        {newRecord && (
          <S.RecordCard aria-label={`Novo recorde: ${newRecord.exerciseName}, ${newRecord.label}`}>
            <S.RecordText>
              <S.ShimmerLabel>NOVO RECORDE</S.ShimmerLabel>
              <S.RecordName>{newRecord.exerciseName}</S.RecordName>
            </S.RecordText>
            <S.RecordValue>
              {newRecord.label.split(" kg")[0]}
              <S.StatUnit> kg × {newRecord.reps}</S.StatUnit>
            </S.RecordValue>
          </S.RecordCard>
        )}

        {mode.showCheckIn && (
          <CheckInForm
            state={checkIn}
            hadBoxing={hadBoxing}
            onToggleBoxing={setBoxingChoice}
            onChange={setCheckIn}
            onSubmit={finish}
          />
        )}

        <S.Actions>
          <S.RichButton type="button" onClick={finish} disabled={rate.isPending}>
            {rate.isPending ? "Salvando..." : mode.primaryLabel}
          </S.RichButton>
          <S.LinkRow>
            <Button variant="ghost" block={false} onClick={() => setShowSets(true)} disabled={!records.length}>
              Ver séries
            </Button>
            <Button variant="ghost" block={false} onClick={() => setShowShare(true)} disabled={!records.length}>
              Compartilhar
            </Button>
            <Button variant="ghost" block={false} onClick={() => router.push("/progress")}>
              Ver histórico
            </Button>
          </S.LinkRow>
        </S.Actions>
      </S.Content>

      <GlassSheet open={showSets} onClose={() => setShowSets(false)} title="Séries do treino" maxHeight="80dvh">
        {groups.map((g) => (
          <S.ExerciseBlock key={g.name}>
            <strong>{g.name}</strong>
            {g.records.map((r) => (
              <S.SetLine key={r._id ?? `${r.seriesOrder}`}>
                <span>
                  {r.seriesOrder}. {seriesLabel(r.seriesType)}
                </span>
                <span>
                  {loggedSummary(r)}
                  {typeof r.rirActual === "number" ? ` · RIR ${r.rirActual}` : ""}
                </span>
              </S.SetLine>
            ))}
          </S.ExerciseBlock>
        ))}
      </GlassSheet>

      {showShare && (
        <ShareSheet
          dayName={title.toUpperCase()}
          date={now.toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}
          stats={{ ...share.stats, duration: minutes !== null ? `${minutes}min` : "—" }}
          topExercises={share.topExercises}
          muscleGroups={share.muscleGroups}
          onClose={() => setShowShare(false)}
        />
      )}
    </S.Page>
  );
}

type Ratings = Omit<CheckInState, "hadBoxing">;

const FIELDS: Array<{ key: "effort" | "sleep" | "boxing"; label: string }> = [
  { key: "effort", label: "Esforço do treino" },
  { key: "sleep", label: "Sono da última noite" },
  { key: "boxing", label: "Último boxe (velocidade, footwork)" },
];

function CheckInForm({
  state,
  hadBoxing,
  onToggleBoxing,
  onChange,
  onSubmit,
}: {
  state: Ratings;
  hadBoxing: boolean;
  onToggleBoxing: (checked: boolean) => void;
  onChange: (next: Ratings) => void;
  onSubmit: () => void;
}) {
  const baseId = useId();
  return (
    <S.CheckIn
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      aria-label="Check-in do treino"
    >
      <S.CheckInHead>
        <strong>Como foi?</strong>
        <span>0 a 10 · opcional</span>
      </S.CheckInHead>

      {FIELDS.filter((f) => f.key !== "boxing").map((f) => (
        <RangeField key={f.key} id={`${baseId}-${f.key}`} label={f.label} value={state[f.key]} onChange={(v) => onChange({ ...state, [f.key]: v })} />
      ))}

      <S.CheckLabel>
        <input
          type="checkbox"
          checked={hadBoxing}
          onChange={(e) => onToggleBoxing(e.target.checked)}
        />
        <S.CheckBox $checked={hadBoxing} aria-hidden="true">
          {hadBoxing && (
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2.5 7.5l3 3 6-7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </S.CheckBox>
        Teve boxe desde o último treino
      </S.CheckLabel>

      {hadBoxing && (
        <RangeField
          id={`${baseId}-boxing`}
          label={FIELDS[2].label}
          value={state.boxing}
          onChange={(v) => onChange({ ...state, boxing: v })}
        />
      )}

      <S.Hint>Duas notas de boxe de 5 ou menos seguidas: o app sugere cortar o circuito do C, depois os acessórios.</S.Hint>
    </S.CheckIn>
  );
}

function RangeField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (value: number) => void;
}) {
  return (
    <S.Field>
      <S.FieldHead>
        <label htmlFor={id}>{label}</label>
        <S.FieldValue $empty={value === null} aria-hidden="true">
          {value ?? "—"}
        </S.FieldValue>
      </S.FieldHead>
      <S.Range
        id={id}
        type="range"
        min={0}
        max={10}
        step={1}
        value={value ?? 5}
        $untouched={value === null}
        aria-valuetext={value === null ? "sem nota" : String(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        onClick={(e) => value === null && onChange(Number((e.target as HTMLInputElement).value))}
      />
    </S.Field>
  );
}

function groupByExercise(records: LoggedSet[]) {
  const map = new Map<string, LoggedSet[]>();
  records.forEach((r) => {
    if (!map.has(r.exerciseName)) map.set(r.exerciseName, []);
    map.get(r.exerciseName)!.push(r);
  });
  return Array.from(map.entries()).map(([name, list]) => ({
    name,
    records: [...list].sort((a, b) => a.seriesOrder - b.seriesOrder),
  }));
}

/** Dados do card de compartilhar (mesma regra de antes). */
function useShareData(
  records: LoggedSet[],
  groups: Array<{ name: string; records: LoggedSet[] }>,
  sheetExercises: Array<{ name: string; muscleGroup?: string }> | undefined,
) {
  return useMemo(() => {
    const kg = records.reduce((acc, r) => acc + recordVolume(r), 0);
    const stats = {
      kg: Math.round(kg * 10) / 10,
      series: records.length,
      exercises: groups.length,
    };
    const topExercises = groups
      .map((g) => {
        const loaded = g.records.filter((r) => r.weight !== undefined && r.repsCompleted !== undefined);
        if (!loaded.length) return null;
        const working = loaded.filter((r) => isWorkSet(r.seriesType));
        const pool = working.length ? working : loaded;
        const best = pool.reduce((b, r) => ((r.weight ?? 0) > (b.weight ?? 0) ? r : b), pool[0]);
        return { name: g.name, bestWeight: best.weight ?? 0, bestReps: best.repsCompleted ?? 0 };
      })
      .filter((e): e is ShareCardExercise => e !== null)
      .sort((a, b) => b.bestWeight - a.bestWeight)
      .slice(0, 5);
    const muscleGroups = Array.from(
      new Set(
        groups
          .map((g) => sheetExercises?.find((e) => e.name === g.name)?.muscleGroup)
          .filter((m): m is string => !!m)
          .map((m) => m.toUpperCase()),
      ),
    );
    return { stats, topExercises, muscleGroups };
  }, [records, groups, sheetExercises]);
}
