"use client";

import { useState } from "react";
import styled from "styled-components";

import { BackPill, Display, LockIcon, Mono, Num, PuPage, Row, Text, ToggleChip, TrophyIcon } from "@/components/punchup/ui";
import { usePunchupProgress } from "@/hooks/usePunchup";
import type { AchievementCategory } from "@/types/punchup";

import { LoadingState, OfflineEmpty } from "../components/common";

const FILTERS: Array<{ value: AchievementCategory | "all"; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "streak", label: "Sequência" },
  { value: "rounds", label: "Rounds" },
  { value: "levels", label: "Níveis" },
  { value: "gym", label: "Academia" },
];

/** Conquistas (PU_Conquistas): desbloqueadas em carmim inclinado, bloqueadas tracejadas com a meta. */
export default function AchievementsPage() {
  const progress = usePunchupProgress();
  const [filter, setFilter] = useState<AchievementCategory | "all">("all");
  const list = progress.data?.achievements ?? [];
  const unlocked = list.filter((a) => a.unlockedAt).length;
  const shown = list.filter((a) => filter === "all" || a.category === filter);

  return (
    <PuPage>
      <BackPill href="/punchup" label="PunchUp" />
      <Row $between>
        <Display $size={48}>Conquistas</Display>
        {progress.data && (
          <Num>
            {unlocked}
            <span style={{ color: "var(--lu-text-2)" }}> / {list.length}</span>
          </Num>
        )}
      </Row>
      {!progress.data ? (
        progress.isError ? <OfflineEmpty /> : <LoadingState />
      ) : (
        <>
          <Row $gap={8} $wrap role="group" aria-label="Filtrar conquistas">
            {FILTERS.map((f) => (
              <ToggleChip key={f.value} $on={filter === f.value} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
                {f.label}
              </ToggleChip>
            ))}
          </Row>
          {unlocked === 0 && (
            <Text $muted>Nenhuma conquista ainda. A primeira sai no primeiro treino completo ou no primeiro boxe registrado.</Text>
          )}
          <Grid>
            {shown.map((a) => {
              const done = !!a.unlockedAt;
              return (
                <Card key={a.id} $done={done}>
                  {done ? (
                    <span className="medal" aria-hidden="true">
                      <span>
                        <TrophyIcon size={22} />
                      </span>
                    </span>
                  ) : (
                    <span className="lock" aria-hidden="true">
                      <LockIcon />
                    </span>
                  )}
                  <strong>{a.name}</strong>
                  <Text $muted $size={13}>
                    {a.goal}
                  </Text>
                  {a.homage && (
                    <Text $muted $size={13}>
                      {a.homage}
                    </Text>
                  )}
                  <Mono $tone={done ? "box" : "muted"}>
                    {done
                      ? `Desbloqueada ${new Date(a.unlockedAt!).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}`
                      : `${Math.min(a.current, a.target)} / ${a.target}`}
                  </Mono>
                </Card>
              );
            })}
          </Grid>
        </>
      )}
    </PuPage>
  );
}

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
`;

const Card = styled.article<{ $done: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 22px;
  background: ${({ $done }) => ($done ? "var(--lu-surface)" : "transparent")};
  border: ${({ $done }) => ($done ? "1.5px solid var(--lu-box)" : "1.5px dashed var(--lu-line-strong)")};
  strong {
    font-size: 15px;
  }
  .medal {
    width: 48px;
    height: 48px;
    border-radius: 16px;
    background: var(--lu-box);
    color: var(--lu-on-box);
    display: grid;
    place-items: center;
    transform: skewX(-10deg);
    span {
      display: flex;
      transform: skewX(10deg);
    }
  }
  .lock {
    width: 48px;
    height: 48px;
    border-radius: 16px;
    border: 1.5px dashed var(--lu-line-strong);
    color: var(--lu-text-3);
    display: grid;
    place-items: center;
  }
`;
