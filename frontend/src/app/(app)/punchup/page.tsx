"use client";

import Link from "next/link";
import styled from "styled-components";

import { LoadupSymbol, PunchupWordmark } from "@/components/punchup/brand";
import {
  BackPill,
  Display,
  GearIcon,
  IconLink,
  Mono,
  Num,
  PuCard,
  PuPage,
  Row,
  SkewTag,
  Text,
  TrophyIcon,
  XpBar,
} from "@/components/punchup/ui";
import { BlockTimeline } from "@/components/punchup/visuals";
import { usePunchupContent, usePunchupProgress } from "@/hooks/usePunchup";
import { resolveBlocks, templateMap } from "@/lib/punchup/plan";

import { LoadingState, OfflineEmpty, PrimaryLink, sessionSummary } from "./components/common";

/** Hub do PunchUp (PU_Hub): nível e XP, próximo treino, boxe na semana e última conquista. */
export default function PunchupHubPage() {
  const content = usePunchupContent();
  const progress = usePunchupProgress();
  const p = progress.data;
  const c = content.data;

  const header = (
    <Row $between style={{ height: 44 }}>
      <BackPill href="/home" label="Loadup" icon={<LoadupSymbol size={18} />} />
      <IconLink href="/punchup/config" aria-label="Configurações do PunchUp">
        <GearIcon />
      </IconLink>
    </Row>
  );

  if (!p || !c) {
    return (
      <PuPage>
        {header}
        {progress.isError || content.isError ? <OfflineEmpty /> : <LoadingState />}
      </PuPage>
    );
  }

  const next = p.next ? c.sessions.find((s) => s.slug === p.next!.slug) : undefined;
  const templates = templateMap(c.templates);
  const blocks = next ? resolveBlocks(next, { equipment: p.settings.equipment }) : [];
  const sessionNumber = next && !next.isTest ? Math.min(next.order, p.levelSessionCount) : null;
  const target = p.week.target;

  return (
    <PuPage>
      {header}

      <Header>
        <PunchupWordmark size={28} />
        <div className="xp">
          <Row $between>
            <Mono>
              {p.levelLabel}
              {sessionNumber ? ` · Sessão ${sessionNumber} de ${p.levelSessionCount}` : next?.isTest ? " · Prova" : ""}
            </Mono>
            <Link href="/punchup/trilha" className="xpLink">
              <Num $size={15}>{p.levelXp}</Num>
              <span> / {p.levelXpTarget} XP</span>
            </Link>
          </Row>
          <XpBar value={p.levelXp} target={p.levelXpTarget} label={`XP do nível ${p.levelLabel}`} />
        </div>
      </Header>

      {!p.settings.onboardingDone && (
        <PuCard $dashed>
          <Mono $tone="box">Primeira vez aqui</Mono>
          <Text>Quatro telas rápidas: os golpes têm número, como o round funciona e onde pôr o celular.</Text>
          <Link href="/punchup/primeiros-passos" className="inline-link">
            Ver os primeiros passos ›
          </Link>
        </PuCard>
      )}

      {next ? (
        <NextCard aria-label="Próximo treino">
          <SkewTag>
            <span>{next.isTest ? "Prova do nível" : "Próximo treino"}</span>
          </SkewTag>
          <div className="title">
            <Display $size={48}>{next.title}</Display>
            <Text $muted>{sessionSummary(next, c)}</Text>
          </div>
          <BlockTimeline blocks={blocks} templates={templates} />
          {next.coachNote && (
            <Link href={`/punchup/nota?slug=${next.slug}`} className="note">
              <Mono $tone="box">Nota do treinador{next.coachNoteBy?.via === "claude" ? " · via Claude" : ""}</Mono>
              <Text>{next.coachNote}</Text>
            </Link>
          )}
          <PrimaryLink href={`/punchup/antes?slug=${next.slug}`} $shine>
            Começar treino
          </PrimaryLink>
        </NextCard>
      ) : (
        <PuCard $dashed>
          <Text>Trilha concluída. Escolha qualquer sessão na trilha para repetir.</Text>
        </PuCard>
      )}

      <Grid>
        <PuCard $pad={14}>
          <Mono>Boxe na semana</Mono>
          <Num>
            {p.week.boxingDays}
            <span className="muted">/{target}</span>
          </Num>
          <div className="dots" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${target}, 1fr)` }}>
            {Array.from({ length: target }, (_, i) => (
              <span key={i} className={i < p.week.boxingDays ? "on" : ""} />
            ))}
          </div>
          <Link href="/punchup/academia" className="gym">
            + Boxe na academia
          </Link>
        </PuCard>
        <Link href="/punchup/conquistas" className="ach">
          <PuCard $pad={14} style={{ height: "100%" }}>
            <Mono>{p.lastAchievement ? "Última conquista" : "Conquistas"}</Mono>
            <span className="medal" aria-hidden="true">
              <span>
                <TrophyIcon size={20} />
              </span>
            </span>
            <Text style={{ fontWeight: 700 }}>{p.lastAchievement?.name ?? "Nenhuma ainda"}</Text>
            <Text $muted $size={13}>
              {p.lastAchievement ? "Ver todas" : "A primeira sai no primeiro treino"}
            </Text>
          </PuCard>
        </Link>
      </Grid>

      <Row $wrap $gap={16}>
        <Link href="/punchup/trilha" className="inline-link">
          Trilha ›
        </Link>
        <Link href="/punchup/glossario" className="inline-link">
          Glossário ›
        </Link>
      </Row>
    </PuPage>
  );
}

const Header = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  .xp {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .xpLink {
    color: var(--lu-text);
    text-decoration: none;
    font-size: 13px;
    span:last-child {
      color: var(--lu-text-2);
    }
  }
`;

const NextCard = styled.section`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 18px;
  margin-top: 12px;
  border-radius: 22px;
  background: var(--lu-surface);
  border: 1.5px solid var(--lu-box);
  .title {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .note {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 14px;
    border-top: 1px solid var(--lu-line);
    color: var(--lu-text);
    text-decoration: none;
  }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
  .muted {
    color: var(--lu-text-2);
  }
  .dots {
    display: grid;
    gap: 4px;
    span {
      height: 6px;
      border-radius: 3px;
      background: var(--lu-line);
    }
    .on {
      background: var(--lu-box);
    }
  }
  .gym {
    display: flex;
    align-items: center;
    min-height: 44px;
    font-size: 13px;
    font-weight: 700;
    color: var(--lu-text);
    text-decoration: none;
  }
  .ach {
    color: var(--lu-text);
    text-decoration: none;
  }
  .medal {
    width: 40px;
    height: 40px;
    border-radius: 16px;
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
