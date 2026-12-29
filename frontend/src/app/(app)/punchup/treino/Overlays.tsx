"use client";

import { useEffect, useRef, useState } from "react";
import styled from "styled-components";

import { Display, Mono, Text, WarnIcon, formatClock } from "@/components/punchup/ui";
import { BLOCK_LABEL, blockSeconds, TemplateMap } from "@/lib/punchup/plan";
import type { SessionBlock } from "@/types/punchup";

import { PrimaryButton, SecondaryButton } from "../components/common";

const Full = styled.div<{ $bg: string }>`
  position: fixed;
  inset: 0;
  z-index: 45;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: calc(var(--safe-top) + 24px) 20px calc(28px + env(safe-area-inset-bottom, 0px));
  background: ${({ $bg }) => $bg};
  color: var(--lu-text);
  .grow {
    flex: 1;
  }
`;

const BigButton = styled(PrimaryButton)`
  height: 72px;
  font-size: 28px;
`;

/** Na prova, pular round reprova: o primeiro toque só avisa. */
const TEST_WARNING = "Na prova, pular round reprova. Toque de novo para pular";

/** Pausado (PU_RoundPausado): continuar, pular o round, senti dor, encerrar aqui. */
export function PausedScreen({
  info,
  skipLabel,
  warnTest,
  onResume,
  onSkipRound,
  onPain,
  onEnd,
  onExit,
}: {
  info: string;
  /** "Pular este round" (no meio dele) ou "Pular próximo round" (no descanso); null sem round pela frente. */
  skipLabel: string | null;
  warnTest: boolean;
  onResume: () => void;
  onSkipRound: () => void;
  onPain: () => void;
  onEnd: () => void;
  /** Sair para o resto do app: o treino fica pausado e volta pelo botão flutuante. */
  onExit: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);
  return (
    <Full $bg="var(--pu-pause-bg)" role="dialog" aria-modal="true" aria-label="Treino pausado">
      <Mono>{info}</Mono>
      <Display $size={56}>Pausado</Display>
      <Text $muted>O tempo do round parou. Sem pressa.</Text>
      <div className="grow" />
      <BigButton onClick={onResume} autoFocus>
        Continuar
      </BigButton>
      {skipLabel && (
        <SecondaryButton
          $tone={confirmSkip ? "danger" : undefined}
          onClick={() => (warnTest && !confirmSkip ? setConfirmSkip(true) : onSkipRound())}
        >
          {confirmSkip ? TEST_WARNING : skipLabel}
        </SecondaryButton>
      )}
      <SecondaryButton onClick={onExit}>Sair do treino · fica pausado</SecondaryButton>
      <SecondaryButton $tone="warn" onClick={onPain}>
        <WarnIcon size={18} /> Senti dor
      </SecondaryButton>
      <SecondaryButton $tone="danger" onClick={() => (confirm ? onEnd() : setConfirm(true))}>
        <WarnIcon size={18} /> {confirm ? "Toque de novo para encerrar" : "Encerrar treino aqui"}
      </SecondaryButton>
    </Full>
  );
}

/** Dor (PU_RoundDor): pare agora; o treino fica salvo e marcado com dor. */
export function PainScreen({ onStop, onDiscomfort }: { onStop: () => void; onDiscomfort: () => void }) {
  return (
    <Full $bg="var(--pu-pain-bg)" role="alertdialog" aria-modal="true" aria-label="Senti dor">
      <PainIcon>
        <WarnIcon size={96} />
      </PainIcon>
      <Display $size={56}>Pare agora</Display>
      <Text>Dor não faz parte do treino. Respire, beba água e não volte a socar com dor.</Text>
      <Text $muted>
        Se a dor continuar, voltar no próximo treino ou vier com inchaço ou formigamento, procure um médico ou
        fisioterapeuta antes de treinar de novo.
      </Text>
      <Text $muted $size={13}>
        O treino fica salvo e marcado com dor (o treinador vê no histórico).
      </Text>
      <div className="grow" />
      <WarnButton type="button" onClick={onStop} autoFocus>
        Encerrar treino
      </WarnButton>
      <SecondaryButton onClick={onDiscomfort}>Foi só desconforto · voltar</SecondaryButton>
    </Full>
  );
}

const PainIcon = styled.div`
  color: var(--pu-pain-accent);
`;

const WarnButton = styled.button`
  width: 100%;
  height: 64px;
  border: 0;
  border-radius: var(--lu-radius-md);
  background: var(--pu-pain-accent);
  color: #0a0a0b;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 24px;
  text-transform: uppercase;
  cursor: pointer;
`;

/** Troca de bloco (PU_RoundTrocaBloco): próximo bloco e início automático em 0:45. */
export function TransitionScreen({
  done,
  next,
  nextNumber,
  total,
  templates,
  endsAt,
  warnTest,
  onStart,
  onSkip,
  onExit,
}: {
  done: SessionBlock;
  next: SessionBlock;
  nextNumber: number;
  total: number;
  templates: TemplateMap;
  endsAt: number;
  /** Prova com rounds no próximo bloco: pular reprova, o primeiro toque só avisa. */
  warnTest: boolean;
  onStart: () => void;
  onSkip: () => void;
  onExit: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [confirmSkip, setConfirmSkip] = useState(false);
  const fired = useRef(false);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (now >= endsAt && !fired.current) {
      fired.current = true;
      onStart();
    }
  }, [now, endsAt, onStart]);
  const minutes = Math.max(1, Math.round(blockSeconds(next, templates) / 60));
  return (
    <Full $bg="var(--lu-bg)">
      <Mono $tone="box">{BLOCK_LABEL[done.kind]} concluído</Mono>
      <Display $size={48}>
        Bloco {nextNumber} de {total}
      </Display>
      <Progress aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < nextNumber - 1 ? "on" : i === nextNumber - 1 ? "now" : ""} />
        ))}
      </Progress>
      <NextBlock>
        <Mono>Próximo bloco</Mono>
        <strong>{next.title}</strong>
        <Text $muted>
          {next.rounds ? `${next.rounds.length} rounds` : `${next.items?.length ?? 0} exercícios`}
          {next.laps && next.laps > 1 ? ` · ${next.laps} voltas` : ""} · ≈ {minutes} min
        </Text>
        {next.note && <Text $size={13}>{next.note}</Text>}
      </NextBlock>
      <Mono $tone="text" aria-live="polite">
        Começa sozinho em {formatClock((endsAt - now) / 1000)}
      </Mono>
      <div className="grow" />
      <PrimaryButton onClick={onStart}>Começar agora</PrimaryButton>
      <SecondaryButton
        $tone={confirmSkip ? "danger" : undefined}
        onClick={() => (warnTest && !confirmSkip ? setConfirmSkip(true) : onSkip())}
      >
        {confirmSkip ? TEST_WARNING : "Pular este bloco"}
      </SecondaryButton>
      <SecondaryButton onClick={onExit}>Sair do treino</SecondaryButton>
    </Full>
  );
}

const Progress = styled.div`
  display: flex;
  gap: 4px;
  span {
    flex: 1;
    height: 8px;
    border-radius: 4px;
    background: var(--lu-surface-2);
  }
  .on {
    background: var(--lu-box);
  }
  .now {
    background: var(--lu-box-muted);
    box-shadow: inset 0 0 0 1.5px var(--lu-box-text);
  }
`;

const NextBlock = styled.section`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 22px;
  background: var(--lu-surface);
  border: 1.5px solid var(--lu-box);
  strong {
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: 28px;
    text-transform: uppercase;
    line-height: 1;
  }
`;
