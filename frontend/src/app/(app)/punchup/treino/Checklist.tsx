"use client";

import { useEffect, useState } from "react";
import styled from "styled-components";

import { BigCheck, Display, Mono, Text, formatClock } from "@/components/punchup/ui";
import { getPunchupAudio } from "@/lib/punchup/audio";
import { BLOCK_LABEL, glossaryName } from "@/lib/punchup/plan";
import type { PunchupRun } from "@/lib/punchup/run";
import type { GlossaryEntry, SessionBlock } from "@/types/punchup";

import { PrimaryButton, SecondaryButton } from "../components/common";

interface Props {
  run: PunchupRun;
  block: SessionBlock;
  blockNumber: number;
  blockCount: number;
  glossary: GlossaryEntry[];
  online: boolean;
  onToggle: (index: number) => void;
  onCompleteLap: () => void;
  onSkipRest: () => void;
  onPain: () => void;
  onEnd: () => void;
  /** Sair para o resto do app; o treino continua salvo. */
  onExit: () => void;
}

/** Bloco fora do round (PU_Circuito): aquecimento, circuito e desaquecimento em checklist. */
export function Checklist({ run, block, blockNumber, blockCount, glossary, online, onToggle, onCompleteLap, onSkipRest, onPain, onEnd, onExit }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [timer, setTimer] = useState<{ index: number; endsAt: number } | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const items = block.items ?? [];
  const laps = block.kind === "circuit" ? (block.laps ?? 1) : 1;
  const resting = run.lapRestEndsAt !== null && run.lapRestEndsAt > now;

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  // Fim da contagem de um item por tempo: bipe e marca o item.
  useEffect(() => {
    if (timer && now >= timer.endsAt) {
      getPunchupAudio().play("bell");
      if (!run.checked.includes(timer.index)) onToggle(timer.index);
      setTimer(null);
    }
  }, [now, timer, run.checked, onToggle]);

  const allDone = items.length > 0 && items.every((_, i) => run.checked.includes(i));

  return (
    <Wrap>
      <Mono>
        Bloco {blockNumber} de {blockCount} · {BLOCK_LABEL[block.kind]}
        {!online && " · sem internet, salvo no aparelho"}
      </Mono>
      {laps > 1 ? (
        <Display $size={56}>
          Volta {run.lap}/{laps}
        </Display>
      ) : (
        <Display $size={48}>{block.title}</Display>
      )}
      {block.note && <Text $muted>{block.note}</Text>}

      {resting && (
        <Rest role="timer">
          <span>
            <span className="m">Descanso entre voltas</span>
            <strong>{formatClock((run.lapRestEndsAt! - now) / 1000)}</strong>
          </span>
          <button type="button" onClick={onSkipRest}>
            Pular
          </button>
        </Rest>
      )}

      <ul>
        {items.map((item, i) => {
          const name = glossaryName(glossary, item.exerciseId);
          const video = glossary.find((g) => g.id === item.exerciseId)?.videoUrl;
          const checked = run.checked.includes(i);
          const counting = timer?.index === i;
          return (
            <li key={`${run.lap}-${i}`} className={checked ? "done" : ""}>
              <BigCheck checked={checked} onChange={() => onToggle(i)} label={`${name}, ${item.target}`}>
                <span className="txt">
                  <span className="name">{name}</span>
                  {item.note && <span className="note">{item.note}</span>}
                </span>
              </BigCheck>
              {item.durationSec ? (
                <button
                  type="button"
                  className="pill"
                  aria-label={counting ? `Contando ${name}` : `Contar ${item.target} de ${name}`}
                  onClick={() => {
                    void getPunchupAudio().unlock();
                    setTimer(counting ? null : { index: i, endsAt: Date.now() + item.durationSec! * 1000 });
                  }}
                >
                  {counting ? formatClock((timer!.endsAt - now) / 1000) : item.target}
                </button>
              ) : (
                <span className="target">{item.target}</span>
              )}
              {video && (
                <a className="video" href={video} target="_blank" rel="noopener noreferrer" aria-label={`Vídeo de exemplo: ${name}`}>
                  ▶
                </a>
              )}
            </li>
          );
        })}
      </ul>

      <PrimaryButton onClick={onCompleteLap} disabled={resting}>
        {laps > 1 && run.lap < laps ? `Concluir volta ${run.lap}` : `Concluir ${BLOCK_LABEL[block.kind].toLowerCase()}`}
      </PrimaryButton>
      {!allDone && <Text $muted $size={13}>Dá para concluir sem marcar tudo: vale o que você fez.</Text>}
      <div className="secondary">
        <SecondaryButton onClick={onExit}>Sair do treino</SecondaryButton>
        <SecondaryButton $tone="warn" onClick={onPain}>
          Senti dor
        </SecondaryButton>
        <SecondaryButton $tone="danger" onClick={() => (confirmEnd ? onEnd() : setConfirmEnd(true))}>
          {confirmEnd ? "Toque de novo para encerrar" : "Encerrar treino aqui"}
        </SecondaryButton>
      </div>
    </Wrap>
  );
}

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 0;
    border-bottom: 1px solid var(--lu-line);
  }
  li > button:first-child {
    flex: 1;
    min-width: 0;
  }
  .txt {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .name {
    font-size: 17px;
    font-weight: 600;
  }
  .note {
    font-size: 13px;
    color: var(--lu-text-2);
  }
  .done .name {
    text-decoration: line-through;
    color: var(--lu-text-2);
  }
  .target {
    font-family: var(--lu-font-display);
    font-weight: 700;
    font-size: 28px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .pill {
    min-height: 44px;
    min-width: 72px;
    padding: 0 14px;
    border-radius: 999px;
    border: 1.5px solid var(--lu-box);
    background: var(--lu-box-muted);
    color: var(--lu-box-text);
    font-family: var(--lu-font-display);
    font-weight: 700;
    font-size: 20px;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }
  .video {
    flex: none;
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border-radius: 12px;
    border: 1px solid var(--lu-line-strong);
    color: var(--lu-text);
    text-decoration: none;
  }
  .secondary {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
`;

const Rest = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 18px;
  background: var(--pu-rest-bg);
  color: var(--pu-rest-ink);
  span {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .m {
    font-family: var(--lu-font-mono);
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }
  strong {
    font-family: var(--lu-font-display);
    font-weight: 700;
    font-size: 48px;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  button {
    min-height: 44px;
    padding: 0 16px;
    border-radius: 999px;
    border: 1px solid currentColor;
    background: transparent;
    color: inherit;
    font: 600 15px var(--lu-font-body);
  }
`;
