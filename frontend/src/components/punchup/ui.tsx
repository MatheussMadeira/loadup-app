"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import styled, { css } from "styled-components";

/**
 * Peças comuns das telas do PunchUp (SPEC-PUNCHUP "Tipografia e espaço"):
 * escala fixa 200/56/48/28/20/15/13/11, 12 px dentro do card, 20 entre
 * blocos, 32 entre seções.
 */

export const PuPage = styled.main<{ $nav?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 12px 20px ${({ $nav = true }) => ($nav ? "140px" : "32px")};
  max-width: 560px;
  margin: 0 auto;
  width: 100%;
  color: var(--lu-text);
  .inline-link {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--lu-box-text);
    font-weight: 600;
    font-size: 15px;
    text-decoration: none;
  }
`;

export const Mono = styled.div<{ $tone?: "muted" | "box" | "warn" | "text" }>`
  font-family: var(--lu-font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ $tone }) =>
    $tone === "box" ? "var(--lu-box-text)" : $tone === "warn" ? "var(--lu-warn)" : $tone === "text" ? "var(--lu-text)" : "var(--lu-text-3)"};
`;

export const Display = styled.h1<{ $size?: 20 | 28 | 48 | 56 }>`
  margin: 0;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: ${({ $size }) => $size ?? 48}px;
  line-height: 0.92;
  text-transform: uppercase;
  overflow-wrap: anywhere;
`;

export const Num = styled.span<{ $size?: number }>`
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: ${({ $size }) => $size ?? 28}px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
`;

export const Text = styled.p<{ $muted?: boolean; $size?: 13 | 15 | 20 }>`
  margin: 0;
  font-size: ${({ $size }) => $size ?? 15}px;
  line-height: 1.4;
  color: ${({ $muted }) => ($muted ? "var(--lu-text-2)" : "var(--lu-text)")};
`;

export const PuCard = styled.section<{ $accent?: boolean; $dashed?: boolean; $pad?: number }>`
  background: var(--lu-surface);
  border: ${({ $accent, $dashed }) =>
    $accent ? "1.5px solid var(--lu-box)" : `1px ${$dashed ? "dashed" : "solid"} var(--lu-line)`};
  border-radius: 22px;
  padding: ${({ $pad }) => $pad ?? 16}px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

/** Etiqueta inclinada ("PRÓXIMO TREINO"). */
export const SkewTag = styled.span`
  align-self: flex-start;
  display: inline-block;
  padding: 4px 10px;
  transform: skewX(-12deg);
  background: var(--lu-box);
  color: var(--lu-on-box);
  font-family: var(--lu-font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  & > span {
    display: inline-block;
    transform: skewX(12deg);
  }
`;

export const Chip = styled.span<{ $tone?: "box" | "muted" | "warn" | "ink" }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  padding: 6px 12px;
  border-radius: 999px;
  font-family: var(--lu-font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  ${({ $tone }) =>
    $tone === "box"
      ? css`
          background: var(--lu-box-muted);
          color: var(--lu-box-text);
        `
      : $tone === "warn"
        ? css`
            background: var(--lu-warn-bg);
            color: var(--lu-warn);
          `
        : $tone === "ink"
          ? css`
              background: rgba(0, 0, 0, 0.82);
              color: #fff;
            `
          : css`
              background: var(--lu-surface-2);
              color: var(--lu-text-2);
            `}
`;

/** Botão-pílula de toque (seleção: chips da Academia, equipamento, filtros). */
export const ToggleChip = styled.button<{ $on: boolean }>`
  min-height: 44px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid ${({ $on }) => ($on ? "var(--lu-box)" : "var(--lu-line-strong)")};
  background: ${({ $on }) => ($on ? "var(--lu-box)" : "transparent")};
  color: ${({ $on }) => ($on ? "var(--lu-on-box)" : "var(--lu-text)")};
  font-family: var(--lu-font-body);
  font-weight: 600;
  font-size: 15px;
  cursor: pointer;
`;

export const Row = styled.div<{ $gap?: number; $between?: boolean; $wrap?: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ $gap }) => $gap ?? 12}px;
  ${({ $between }) => $between && "justify-content: space-between;"}
  ${({ $wrap }) => $wrap && "flex-wrap: wrap;"}
`;

/** Barra de XP: carmim sobre surface-2; o ganho listrado. */
export function XpBar({ value, target, gain = 0, label }: { value: number; target: number; gain?: number; label: string }) {
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / Math.max(1, target)) * 100))}%`;
  const before = Math.max(0, value - gain);
  return (
    <StyledXpBar role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(value, target)}>
      <span className="fill" style={{ width: pct(before) }} />
      {gain > 0 && <span className="gain" style={{ left: pct(before), width: `calc(${pct(value)} - ${pct(before)})` }} />}
    </StyledXpBar>
  );
}

const StyledXpBar = styled.div`
  position: relative;
  height: 6px;
  border-radius: 999px;
  background: var(--lu-surface-2);
  overflow: hidden;
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--lu-box);
    border-radius: 999px;
    transition: width 600ms var(--lu-ease);
  }
  .gain {
    position: absolute;
    top: 0;
    bottom: 0;
    background: repeating-linear-gradient(-45deg, var(--lu-box) 0 4px, var(--lu-box-stripe) 4px 8px);
  }
  @media (prefers-reduced-motion: reduce) {
    .fill {
      transition: none;
    }
  }
`;

/** "‹ Loadup" / "‹ Voltar": pílula de 44 px no topo. */
export function BackPill({ href, label, icon }: { href?: string; label: string; icon?: React.ReactNode }) {
  const router = useRouter();
  const content = (
    <>
      <span aria-hidden="true">‹</span>
      {icon}
      <span>{label}</span>
    </>
  );
  if (href) {
    return (
      <StyledBack as={Link} href={href}>
        {content}
      </StyledBack>
    );
  }
  return (
    <StyledBack as="button" type="button" onClick={() => router.back()}>
      {content}
    </StyledBack>
  );
}

const StyledBack = styled.a`
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 0 16px 0 12px;
  border-radius: 999px;
  border: 1px solid var(--lu-line);
  background: var(--lu-surface);
  color: var(--lu-text);
  font: 600 15px var(--lu-font-body);
  text-decoration: none;
  cursor: pointer;
  span[aria-hidden] {
    font-size: 22px;
    line-height: 1;
    margin-top: -2px;
  }
`;

export const IconLink = styled(Link)`
  width: 44px;
  height: 44px;
  display: inline-grid;
  place-items: center;
  border-radius: 999px;
  border: 1px solid var(--lu-line);
  background: var(--lu-surface);
  color: var(--lu-text);
`;

export function GearIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

export function WarnIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 2 21h20L12 3z" />
      <path d="M12 10v5M12 18v.01" strokeLinecap="round" />
    </svg>
  );
}

export function CheckIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5 10 17 19 7" />
    </svg>
  );
}

export function LockIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function TrophyIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 21h8M9 17h6v4H9z" />
    </svg>
  );
}

/** Checkbox grande (32 px) do circuito e do feedback. */
export function BigCheck({ checked, onChange, label, children }: { checked: boolean; onChange: () => void; label: string; children?: React.ReactNode }) {
  return (
    <StyledCheck type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={onChange} $on={checked}>
      <span className="box">{checked && <CheckIcon size={20} />}</span>
      {children}
    </StyledCheck>
  );
}

const StyledCheck = styled.button<{ $on: boolean }>`
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 56px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--lu-text);
  text-align: left;
  font: inherit;
  cursor: pointer;
  .box {
    flex: none;
    width: 32px;
    height: 32px;
    border-radius: 9px;
    display: grid;
    place-items: center;
    border: 2px solid ${({ $on }) => ($on ? "var(--lu-box)" : "var(--lu-line-strong)")};
    background: ${({ $on }) => ($on ? "var(--lu-box)" : "transparent")};
    color: var(--lu-on-box);
    transition: background var(--lu-dur-tap) var(--lu-ease), border-color var(--lu-dur-tap) var(--lu-ease);
  }
`;

export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
