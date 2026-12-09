"use client";

import Link from "next/link";
import styled from "styled-components";

import { usePunchupContent, usePunchupProgress } from "@/hooks/usePunchup";
import { todayIso } from "@/lib/formatDate";

import { PunchupGlove } from "./brand";

/**
 * Entrada do PunchUp no Início (PU_EntradaInicio): card com borda carmim e o
 * símbolo, dentro da tela limão do Loadup. Abaixo do "Próximo na fila".
 */
export function PunchupHomeCard() {
  const progress = usePunchupProgress();
  const content = usePunchupContent();
  const p = progress.data;
  const next = p?.next;
  const minutes = next ? content.data?.sessions.find((s) => s.slug === next.slug)?.estimates.full.minutes ?? next.estimates.full.minutes : null;
  const boxedToday = p?.week.days.some((d) => d.day === todayIso()) ?? false;
  return (
    <StyledCard href="/punchup" aria-label="PunchUp: boxe em casa">
      <span className="top">
        <span className="brand">
          <PunchupGlove size={28} />
          <span className="word">
            PUNCH<em>UP</em>
          </span>
        </span>
        <span aria-hidden="true" className="chev">
          ›
        </span>
      </span>
      <span className="lead">{boxedToday ? "Boxe de hoje feito. Ver o PunchUp" : "Sem boxe hoje? Treine em casa"}</span>
      {next && (
        <span className="sub">
          {next.isTest ? "Prova" : `Sessão ${next.order}`} · {next.title}
          {minutes ? ` · ≈ ${minutes} min` : ""}
        </span>
      )}
    </StyledCard>
  );
}

/** Meta de boxe da semana (academia + PunchUp), separada da de força, em carmim. */
export function BoxingWeekCard() {
  const week = usePunchupProgress().data?.week;
  const target = Math.max(1, week?.target ?? 3);
  return (
    <StyledWeek href="/punchup">
      <span className="eyebrow">Boxe</span>
      {week ? (
        <>
          <span className="big">
            {week.boxingDays}
            <span>/{target}</span>
          </span>
          <span className="bars" style={{ gridTemplateColumns: `repeat(${target}, minmax(0, 1fr))` }} aria-hidden="true">
            {Array.from({ length: target }, (_, i) => (
              <span key={i} data-on={i < week.boxingDays} />
            ))}
          </span>
        </>
      ) : (
        <span className="muted">…</span>
      )}
    </StyledWeek>
  );
}

const StyledCard = styled(Link)`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 18px;
  border-radius: var(--lu-radius-lg);
  background: var(--lu-surface);
  border: 1.5px solid var(--lu-box);
  color: var(--lu-text);
  text-decoration: none;
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .word {
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: 22px;
    em {
      font-style: italic;
      color: var(--lu-box-text);
    }
  }
  .chev {
    font-size: 26px;
    color: var(--lu-box-text);
  }
  .lead {
    font-size: 17px;
    font-weight: 600;
  }
  .sub {
    font-size: 13px;
    color: var(--lu-text-2);
  }
`;

const StyledWeek = styled(Link)`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border-radius: var(--lu-radius-lg);
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  color: var(--lu-text);
  text-decoration: none;
  .eyebrow {
    font-family: var(--lu-font-mono);
    font-size: 12px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--lu-text-3);
  }
  .big {
    font-family: var(--lu-font-display);
    font-weight: 700;
    font-size: 32px;
    line-height: 1;
    span {
      color: var(--lu-text-3);
    }
  }
  .bars {
    display: grid;
    gap: 4px;
    span {
      height: 6px;
      border-radius: 3px;
      background: var(--lu-line);
    }
    span[data-on="true"] {
      background: var(--lu-box);
    }
  }
  .muted {
    font-size: 13px;
    color: var(--lu-text-2);
  }
`;
