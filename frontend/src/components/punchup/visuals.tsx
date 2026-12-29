"use client";

import { Fragment } from "react";
import styled from "styled-components";

import { ComboStance, comboText, parseCombo } from "@/lib/punchup/combo";
import { BLOCK_LABEL, blockSeconds, TemplateMap } from "@/lib/punchup/plan";
import type { PunchupStance, RoundSegment, SessionBlock } from "@/types/punchup";

/**
 * Chip de combo: um bloco carmim por golpe, com o nome (JAB, DIRETO, CRUZADO,
 * UPPER) e embaixo o lado ("de esquerda") e "no corpo"; defesas por sigla.
 * O lado segue a guarda (canhoto: cruzado de direita é o 3).
 */
export function ComboChips({
  combo,
  size = "sm",
  inverted = false,
  stance = "orthodox",
}: {
  combo: string;
  size?: "sm" | "lg";
  inverted?: boolean;
  stance?: ComboStance;
}) {
  const parts = parseCombo(combo, stance);
  return (
    <StyledCombo $lg={size === "lg"} $inv={inverted} $n={parts.length} role="img" aria-label={`Combo ${comboText(combo, stance)}`}>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {/* Na tela do round o combo quebra linha: sem traço solto, só o espaço. */}
          {i > 0 && size !== "lg" && <span className="dash" aria-hidden="true" />}
          <span className={p.kind === "defense" ? "block def" : "block"}>
            {p.label}
            {(p.side || p.body) && <small>{[p.side, p.body ? "no corpo" : null].filter(Boolean).join(" · ")}</small>}
          </span>
        </Fragment>
      ))}
    </StyledCombo>
  );
}

/**
 * Tamanho do chip grande pelo número de ações. Com os nomes, combos longos
 * quebram em duas linhas (o golpe inteiro nunca quebra).
 */
const LG_SIZES: Record<number, { box: number; font: number; def: number; dash: number; pad: number; sub: number }> = {
  2: { box: 96, font: 52, def: 40, dash: 16, pad: 16, sub: 14 },
  3: { box: 84, font: 42, def: 34, dash: 12, pad: 12, sub: 13 },
  4: { box: 76, font: 36, def: 28, dash: 10, pad: 10, sub: 12 },
  5: { box: 68, font: 31, def: 24, dash: 8, pad: 8, sub: 11 },
  6: { box: 62, font: 28, def: 21, dash: 7, pad: 7, sub: 10 },
};
const lg = (n: number) => LG_SIZES[Math.min(6, Math.max(2, n))];

const StyledCombo = styled.span<{ $lg: boolean; $inv: boolean; $n: number }>`
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: center;
  gap: ${({ $lg }) => ($lg ? "10px 8px" : "4px 0")};
  .block {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-width: ${({ $lg, $n }) => ($lg ? `${lg($n).box}px` : "28px")};
    min-height: ${({ $lg, $n }) => ($lg ? `${lg($n).box}px` : "28px")};
    padding: ${({ $lg, $n }) => ($lg ? `6px ${lg($n).pad}px` : "3px 7px")};
    white-space: nowrap;
    border-radius: ${({ $lg, $n }) => ($lg ? `${Math.round(lg($n).box / 5.5)}px` : "7px")};
    background: ${({ $inv }) => ($inv ? "#FFFFFF" : "var(--lu-box)")};
    color: ${({ $inv }) => ($inv ? "var(--lu-box)" : "var(--lu-on-box)")};
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: ${({ $lg, $n }) => ($lg ? `${lg($n).font}px` : "14px")};
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .def {
    font-size: ${({ $lg, $n }) => ($lg ? `${lg($n).def}px` : "13px")};
    letter-spacing: 0.02em;
  }
  small {
    font-family: var(--lu-font-mono);
    font-style: normal;
    font-weight: 500;
    font-size: ${({ $lg, $n }) => ($lg ? `${lg($n).sub}px` : "8px")};
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-top: 2px;
  }
  .dash {
    width: ${({ $lg, $n }) => ($lg ? `${lg($n).dash}px` : "6px")};
    height: ${({ $lg }) => ($lg ? "4px" : "2px")};
    background: ${({ $inv }) => ($inv ? "#FFFFFF" : "var(--lu-box)")};
  }
`;

const PUNCH_PATHS: Record<string, { d: string; dashed?: boolean; dot?: [number, number] }> = {
  "1": { d: "M30 31 L30 9" },
  "2": { d: "M49 37 L41 9" },
  "3": { d: "M30 31 C14 26 16 12 36 10" },
  "4": { d: "M49 37 C66 30 62 14 42 10" },
  "5": { d: "M30 33 L30 18", dashed: true, dot: [30, 18] },
  "6": { d: "M49 39 L46 22", dashed: true, dot: [46, 22] },
};

/**
 * Diagrama do golpe, visto de cima: ombros, cabeça e as duas luvas. Seta
 * cheia para retos e curvos; tracejada com círculo para o uppercut. Guarda
 * canhota espelha o desenho.
 */
export function PunchDiagram({ token, stance, size = 64 }: { token: string; stance: PunchupStance; size?: number }) {
  const path = PUNCH_PATHS[token];
  const id = `arrow-${token}`;
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
      <defs>
        <marker id={id} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="var(--lu-box-text)" />
        </marker>
      </defs>
      <g transform={stance === "southpaw" ? "translate(80,0) scale(-1,1)" : undefined}>
        <ellipse cx="40" cy="55" rx="21" ry="8" transform="rotate(-24 40 55)" fill="var(--lu-line-strong)" />
        <circle cx="40" cy="50" r="7.5" fill="var(--lu-text-3)" />
        <circle cx="30" cy="36" r="5.5" fill="var(--lu-text-2)" />
        <circle cx="49" cy="42" r="5.5" fill="var(--lu-text-2)" />
        {path && (
          <>
            <path
              d={path.d}
              fill="none"
              stroke="var(--lu-box-text)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={path.dashed ? "3 4" : undefined}
              markerEnd={path.dot ? undefined : `url(#${id})`}
            />
            {path.dot && <circle cx={path.dot[0]} cy={path.dot[1]} r="6" fill="none" stroke="var(--lu-box-text)" strokeWidth="2.5" />}
          </>
        )}
      </g>
    </svg>
  );
}

const BLOCK_FILL: Record<SessionBlock["kind"], string> = {
  warmup: "var(--pu-rest-bg)",
  rope: "var(--lu-box-muted)",
  shadow: "repeating-linear-gradient(-45deg, var(--lu-box) 0 5px, var(--lu-box-stripe) 5px 10px)",
  circuit: "var(--lu-warn)",
  cooldown: "var(--pu-rest-bg)",
};

/** Linha do tempo dos blocos, proporcional aos minutos (Hub e "Antes do treino"). */
export function BlockTimeline({ blocks, templates, height = 28, numbered = false }: { blocks: SessionBlock[]; templates: TemplateMap; height?: number; numbered?: boolean }) {
  const secs = blocks.map((b) => Math.max(60, blockSeconds(b, templates)));
  const total = secs.reduce((a, b) => a + b, 0);
  const label = blocks.map((b, i) => `${BLOCK_LABEL[b.kind]} ${Math.round(secs[i] / 60)} min`).join(", ");
  return (
    <StyledTimeline style={{ height }} role="img" aria-label={`Blocos: ${label}`}>
      {blocks.map((b, i) => (
        <span key={i} className={`seg ${b.kind}`} style={{ flexGrow: secs[i] / total, background: BLOCK_FILL[b.kind] }}>
          {b.kind === "rope" && <span className="inset" />}
          {numbered && <span className="n">{i + 1}</span>}
        </span>
      ))}
    </StyledTimeline>
  );
}

const StyledTimeline = styled.div`
  display: flex;
  gap: 3px;
  width: 100%;
  .seg {
    position: relative;
    flex-basis: 0;
    min-width: 14px;
    border-radius: 6px;
    overflow: hidden;
    display: grid;
    place-items: center;
  }
  .rope {
    border: 1.5px solid var(--lu-box-text);
  }
  .inset {
    position: absolute;
    inset: 35% 10%;
    border-radius: 3px;
    background: var(--lu-box-text);
    opacity: 0.55;
  }
  .n {
    position: relative;
    font-family: var(--lu-font-mono);
    font-size: 11px;
    color: #0a0a0b;
  }
  .shadow .n,
  .rope .n {
    color: #fff;
  }
`;

const SEG_FILL: Record<RoundSegment["type"], string> = {
  free: "var(--lu-line-strong)",
  combo: "var(--lu-box-muted)",
  defense: "var(--lu-box-muted)",
  footwork: "transparent",
  burst: "repeating-linear-gradient(-45deg, var(--lu-box) 0 5px, var(--lu-box-stripe) 5px 10px)",
  rest: "var(--pu-rest-bg)",
  // P5 (treinador): instrução e mão da frente/de trás, cheios na cor da linha forte.
  instruction: "var(--lu-line-strong)",
  lead: "var(--lu-line-strong)",
  rear: "var(--lu-line-strong)",
};

/** Barra de segmentos do round com o marcador "agora" (3 px, cor do texto). */
export function SegmentBar({ segments, progress, height = 16, ink = "var(--lu-text)" }: { segments: RoundSegment[]; progress?: number; height?: number; ink?: string }) {
  const total = segments.reduce((s, x) => s + x.durationSec, 0) || 1;
  return (
    <StyledSegBar style={{ height }} aria-hidden="true">
      {segments.map((s, i) => (
        <span key={i} className={`s ${s.type}`} style={{ flexGrow: s.durationSec / total, background: SEG_FILL[s.type] }} />
      ))}
      {progress !== undefined && <span className="now" style={{ left: `${Math.min(100, progress * 100)}%`, background: ink }} />}
    </StyledSegBar>
  );
}

const StyledSegBar = styled.div`
  position: relative;
  display: flex;
  gap: 3px;
  width: 100%;
  .s {
    flex-basis: 0;
    border-radius: 4px;
  }
  .combo {
    border: 1.5px solid var(--lu-box-text);
  }
  /* Defesa: mesmo fundo do combo, borda tracejada. Footwork: só o contorno tracejado. */
  .defense {
    border: 1.5px dashed var(--lu-box-text);
  }
  .footwork {
    border: 1.5px dashed currentColor;
  }
  /* Instrução: contorno cheio na cor do texto. Mão da frente e de trás: meia barra marcada. */
  .instruction {
    border: 1.5px solid currentColor;
  }
  .lead {
    background-image: linear-gradient(90deg, currentColor 0 30%, transparent 30%) !important;
  }
  .rear {
    background-image: linear-gradient(90deg, transparent 70%, currentColor 70%) !important;
  }
  .now {
    position: absolute;
    top: -6px;
    bottom: -6px;
    width: 3px;
    margin-left: -1.5px;
    border-radius: 2px;
  }
`;
