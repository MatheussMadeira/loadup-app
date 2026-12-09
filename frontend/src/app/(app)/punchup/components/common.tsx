"use client";

import Link from "next/link";
import styled, { css, keyframes } from "styled-components";

import { Skeleton } from "@/components/ui";
import { PuCard, Text } from "@/components/punchup/ui";
import type { PunchupContent, PunchupSessionContent } from "@/types/punchup";
import { templateMap } from "@/lib/punchup/plan";

/** Resumo da sessão: "4 rounds de 2 min · ≈ 45 min · corda". */
export function sessionSummary(session: PunchupSessionContent, content: PunchupContent, short = false): string {
  const templates = templateMap(content.templates);
  const blocks = short ? session.shortBlocks : session.blocks;
  const shadow = blocks.find((b) => b.kind === "shadow");
  const rounds = shadow?.rounds ?? [];
  const first = rounds[0] ? templates.get(rounds[0].templateId) : undefined;
  const len = first ? Math.round(first.segments.reduce((s, x) => s + x.durationSec, 0) / 60) : null;
  const minutes = short ? session.estimates.short.minutes : session.estimates.full.minutes;
  const hasRope = blocks.some((b) => b.kind === "rope");
  return [
    rounds.length ? `${rounds.length} rounds${len ? ` de ${len} min` : ""}` : null,
    `≈ ${minutes} min`,
    hasRope ? "corda" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function LoadingState() {
  return (
    <>
      <Skeleton $h={44} $radius={999} />
      <Skeleton $h={90} />
      <Skeleton $h={320} />
    </>
  );
}

/** Sem cache e sem rede (primeira abertura offline). */
export function OfflineEmpty() {
  return (
    <PuCard $dashed>
      <Text>Sem conexão e sem nada guardado ainda.</Text>
      <Text $muted $size={13}>
        Abra o PunchUp uma vez com internet: as sessões ficam salvas no aparelho para treinar offline depois.
      </Text>
    </PuCard>
  );
}

const sheen = keyframes`
  from { background-position: 150% 0; }
  to { background-position: -50% 0; }
`;

/**
 * Botão principal do módulo (56 px, carmim). `shine`: o único efeito da
 * tela (um brilho que passa uma vez), desligado com movimento reduzido.
 */
export const PrimaryLink = styled(Link)<{ $shine?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 56px;
  border-radius: var(--lu-radius-md);
  background: var(--lu-box);
  color: var(--lu-on-box);
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 22px;
  text-transform: uppercase;
  text-decoration: none;
  ${({ $shine }) =>
    $shine &&
    css`
      background-image: linear-gradient(100deg, transparent 35%, rgba(255, 255, 255, 0.28) 50%, transparent 65%);
      background-size: 250% 100%;
      background-repeat: no-repeat;
      animation: ${sheen} 1400ms var(--lu-ease) 600ms 1 both;
      @media (prefers-reduced-motion: reduce) {
        animation: none;
        background-image: none;
      }
    `}
`;

export const PrimaryButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  height: 56px;
  border: 0;
  border-radius: var(--lu-radius-md);
  background: var(--lu-box);
  color: var(--lu-on-box);
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 22px;
  text-transform: uppercase;
  cursor: pointer;
  &:disabled {
    opacity: 0.55;
  }
`;

export const SecondaryButton = styled.button<{ $tone?: "warn" | "danger" }>`
  width: 100%;
  min-height: 52px;
  border-radius: var(--lu-radius-md);
  border: ${({ $tone }) =>
    $tone === "warn" ? "1.5px solid var(--lu-warn)" : $tone === "danger" ? "1.5px dashed var(--lu-danger-line)" : "1px solid var(--lu-line-strong)"};
  background: ${({ $tone }) => ($tone === "danger" ? "var(--lu-danger-bg)" : "transparent")};
  color: ${({ $tone }) => ($tone === "warn" ? "var(--lu-warn)" : $tone === "danger" ? "var(--lu-danger-text)" : "var(--lu-text)")};
  font: 600 15px var(--lu-font-body);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
`;

