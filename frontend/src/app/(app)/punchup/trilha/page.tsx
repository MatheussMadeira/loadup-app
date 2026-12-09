"use client";

import Link from "next/link";
import styled from "styled-components";

import { BackPill, CheckIcon, Display, LockIcon, Mono, Num, PuCard, PuPage, Row, Text, TrophyIcon, XpBar } from "@/components/punchup/ui";
import { usePunchupProgress } from "@/hooks/usePunchup";
import type { PunchupProgress, TrackSession } from "@/types/punchup";

import { LoadingState, OfflineEmpty } from "../components/common";

/** Trilha (PU_Trilha): níveis com as sessões, prova e o que falta para liberá-la. */
export default function PunchupTrackPage() {
  const progress = usePunchupProgress();
  const p = progress.data;
  return (
    <PuPage>
      <BackPill href="/punchup" label="PunchUp" />
      <Display $size={48}>Trilha</Display>
      {!p ? progress.isError ? <OfflineEmpty /> : <LoadingState /> : <Track p={p} />}
    </PuPage>
  );
}

function Track({ p }: { p: PunchupProgress }) {
  return (
    <>
      {p.track.map((level) => {
        const current = level.state === "current";
        const open = current || level.state === "done" || p.trackFree;
        const normal = level.sessions.filter((s) => !s.isTest).length;
        if (!open) {
          return (
            <PuCard key={level.level} $dashed>
              <Row $between>
                <Display $size={28}>{level.label}</Display>
                <LockIcon />
              </Row>
              <Text $muted $size={13}>
                {normal} sessões e a prova · libera quando você passar na prova do nível anterior
              </Text>
            </PuCard>
          );
        }
        return (
          <LevelCard key={level.level} $current={current}>
            <Row $between>
              <Display $size={28}>{level.label}</Display>
              <Mono $tone={current ? "box" : "muted"}>{current ? "Nível atual" : "Concluído"}</Mono>
            </Row>
            {current && (
              <>
                <Row $between>
                  <Mono>
                    {p.levelSessionsDone} de {p.levelSessionCount} sessões completas
                  </Mono>
                  <span>
                    <Num $size={15}>{p.levelXp}</Num>
                    <span className="muted"> / {p.levelXpTarget} XP</span>
                  </span>
                </Row>
                <XpBar value={p.levelXp} target={p.levelXpTarget} label={`XP do nível ${level.label}`} />
              </>
            )}
            <ol>
              {level.sessions.map((s) => (
                <SessionRow key={s.slug} s={s} />
              ))}
            </ol>
            {current && !p.testUnlocked && p.testMissing.length > 0 && (
              <Text $muted $size={13}>
                Para liberar a prova: {p.testMissing.join("; ")}.
              </Text>
            )}
          </LevelCard>
        );
      })}
      <Text $muted $size={13}>
        O nível nunca desce sozinho. Para mudar à mão, use as configurações do PunchUp.
      </Text>
    </>
  );
}

function SessionRow({ s }: { s: TrackSession }) {
  const href = `/punchup/antes?slug=${s.slug}`;
  const label = s.isTest ? "Prova" : `Sessão ${s.order}`;
  const icon =
    s.state === "done" ? <CheckIcon /> : s.state === "locked" ? <LockIcon /> : s.isTest ? <TrophyIcon /> : <span className="n">{s.order}</span>;
  const action = s.state === "next" ? "Começar" : s.state === "done" ? "Repetir" : s.state === "available" ? "Fazer" : null;
  return (
    <StyledRow $state={s.state}>
      <span className={`icon ${s.state}`}>{icon}</span>
      <span className="txt">
        <Mono>{label}</Mono>
        <span className="title">{s.title}</span>
      </span>
      {action ? (
        <Link href={href} className={s.state === "next" ? "act primary" : "act"} aria-label={`${action}: ${s.title}`}>
          {action}
        </Link>
      ) : (
        <span className="sr-only">bloqueada</span>
      )}
    </StyledRow>
  );
}

const LevelCard = styled.section<{ $current: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: 22px;
  background: var(--lu-surface);
  border: ${({ $current }) => ($current ? "1.5px solid var(--lu-box)" : "1px solid var(--lu-line)")};
  .muted {
    color: var(--lu-text-2);
    font-size: 13px;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
`;

const StyledRow = styled.li<{ $state: TrackSession["state"] }>`
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 60px;
  padding: 8px 10px;
  border-radius: 14px;
  border: ${({ $state }) =>
    $state === "next" ? "1.5px solid var(--lu-box)" : $state === "locked" ? "1px dashed var(--lu-line-strong)" : "1px solid var(--lu-line)"};
  opacity: ${({ $state }) => ($state === "locked" ? 0.7 : 1)};
  .icon {
    flex: none;
    width: 32px;
    height: 32px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    background: var(--lu-surface-2);
    color: var(--lu-text-2);
    font-family: var(--lu-font-display);
    font-weight: 700;
    font-size: 17px;
  }
  .icon.done {
    background: var(--lu-box);
    color: var(--lu-on-box);
  }
  .icon.next {
    background: var(--lu-box-muted);
    color: var(--lu-box-text);
  }
  .txt {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .title {
    font-weight: 600;
    font-size: 15px;
  }
  .act {
    flex: none;
    min-height: 44px;
    padding: 0 14px;
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    border: 1px solid var(--lu-line-strong);
    color: var(--lu-text);
    font-weight: 600;
    font-size: 13px;
    text-decoration: none;
  }
  .act.primary {
    border: 0;
    background: var(--lu-box);
    color: var(--lu-on-box);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
`;
