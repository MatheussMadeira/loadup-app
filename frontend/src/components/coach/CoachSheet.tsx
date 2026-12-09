"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import styled, { keyframes } from "styled-components";

import { ConfirmCard, GlassSheet } from "@/components/ui";
import { CountUp } from "@/components/motion/CountUp";
import { CoachNotice, StreamingReply, useCoach } from "@/hooks/useCoach";
import { boldSegments, COACH_NOT_CONFIGURED, COACH_OFFLINE, paragraphs, quickSuggestions, swapCardLabel, usageHeader } from "@/lib/coach";
import type { CoachMessage, CoachProposal } from "@/types/coach";

interface CoachSheetProps {
  open: boolean;
  onClose: () => void;
  /** "TREINO B · SUPINO INCLINADO". */
  context?: string;
  /** Treino aberto na Execução: o Coach usa os ids dele para propor trocas. */
  workoutId?: string;
  /** "Treino A": título do cartão de troca ("ALTERAR O TREINO A?"). */
  workoutTitle?: string;
  /** Exercício na tela quando o Coach foi aberto. */
  exerciseName?: string;
}

/**
 * Coach IA (ChatIA.dc.html, fase 4): sheet de vidro aberta na Execução.
 * Resposta em stream, indicador do que foi lido, aviso de dor em warn e
 * escrita só pelo cartão de confirmação (nada muda sem o "Trocar").
 */
export function CoachSheet({ open, onClose, context, workoutId, workoutTitle, exerciseName }: CoachSheetProps) {
  const coach = useCoach(open, { workoutId, exerciseName });
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  // Enquanto confere de novo, não afirma "não configurado" com um dado velho.
  const notConfigured = coach.status?.configured === false && !coach.statusFetching;
  const limitReached = coach.status ? coach.status.remaining <= 0 && coach.status.configured : false;
  const disabled =
    !coach.online || notConfigured || limitReached || coach.busy || coach.statusLoading || (coach.status?.configured === false && coach.statusFetching);
  const usage = coach.status?.configured ? usageHeader(coach.status) : null;
  const headerLine = [context, usage].filter(Boolean).join(" · ");
  const usageNode = coach.status?.configured ? (
    <>
      <CountUp value={coach.status.usedToday} />/{coach.status.dailyLimit} HOJE
    </>
  ) : null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [coach.messages.length, coach.reply?.content, coach.reply?.tools.length, coach.reply?.proposal, coach.notice]);

  const submit = (text: string) => {
    if (disabled || !text.trim()) return;
    void coach.send(text);
    setDraft("");
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit(draft);
  };

  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      title="Coach"
      strong
      header={
        <StyledHeader>
          <StyledHeading>
            <StyledTitle>Coach</StyledTitle>
            {headerLine && (
              <StyledContext aria-label={headerLine}>
                {context?.toUpperCase()}
                {context && usageNode ? " · " : ""}
                {usageNode}
              </StyledContext>
            )}
          </StyledHeading>
        </StyledHeader>
      }
    >
      <StyledLayout>
        <StyledThread aria-live="polite" aria-busy={coach.busy}>
          {notConfigured ? (
            <CoachBubble>
              <span>{COACH_NOT_CONFIGURED}</span>
              <StyledMuted>O resto do app funciona normalmente. Quando a chave estiver no servidor, o Coach responde aqui.</StyledMuted>
            </CoachBubble>
          ) : (
            <>
              {coach.messagesLoading && <StyledToolLine>carregando a conversa…</StyledToolLine>}
              {!coach.messagesLoading && coach.messages.length === 0 && !coach.reply && (
                <CoachBubble>
                  <span>
                    Pergunte sobre o treino de hoje: carga, troca de exercício, cansaço do boxe. Eu leio seu histórico e só
                    mudo o treino se você tocar em <b>Trocar</b>.
                  </span>
                </CoachBubble>
              )}
              {coach.messages.map((m) => (
                <MessageView key={m._id} message={m} workoutTitle={m.proposal?.workoutId === workoutId ? workoutTitle : undefined} onDecide={(id, confirm) => coach.decide.mutate({ id, confirm })} deciding={coach.decide.isPending ? coach.decide.variables?.id : undefined} />
              ))}
              {coach.reply && <ReplyView reply={coach.reply} />}
            </>
          )}
          {coach.notice && <NoticeView notice={coach.notice} />}
          {coach.decide.isError && (
            <StyledWarnLine role="alert">Não deu para aplicar agora. Tente de novo.</StyledWarnLine>
          )}
          <div ref={endRef} />
        </StyledThread>

        {!coach.online && <StyledOffline role="status">{COACH_OFFLINE}</StyledOffline>}
        {limitReached && coach.online && (
          <StyledOffline role="status">Limite diário do Coach atingido ({coach.status?.dailyLimit} perguntas). Volta amanhã.</StyledOffline>
        )}

        {!notConfigured && (
          <StyledPills aria-label="Sugestões">
            {quickSuggestions(exerciseName).map((s) => (
              <StyledPill key={s} type="button" disabled={disabled} onClick={() => submit(s)}>
                {s}
              </StyledPill>
            ))}
          </StyledPills>
        )}

        <StyledComposer onSubmit={onSubmit}>
          <StyledSrOnly as="label" htmlFor="coach-pergunta">
            Pergunta para o Coach
          </StyledSrOnly>
          <StyledInput
            id="coach-pergunta"
            type="text"
            value={draft}
            maxLength={1000}
            enterKeyHint="send"
            autoComplete="off"
            placeholder={notConfigured ? "Coach ainda não configurado" : "Pergunte sobre o treino…"}
            disabled={!coach.online || notConfigured || limitReached}
            onChange={(e) => setDraft(e.target.value)}
          />
          <StyledSend type="submit" aria-label="Enviar" disabled={disabled || !draft.trim()}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </StyledSend>
        </StyledComposer>
      </StyledLayout>
    </GlassSheet>
  );
}

function MessageView({
  message,
  onDecide,
  deciding,
  workoutTitle,
}: {
  message: CoachMessage;
  workoutTitle?: string;
  onDecide: (id: string, confirm: boolean) => void;
  deciding?: string;
}) {
  if (message.role === "user") return <StyledUserBubble>{message.content}</StyledUserBubble>;
  return (
    <>
      {message.tools.map((t) => (
        <ToolLine key={t} label={t} />
      ))}
      {message.content && <AnswerBubble content={message.content} />}
      {message.proposal && (
        <ProposalView proposal={message.proposal} workoutTitle={workoutTitle} onDecide={onDecide} busy={deciding === message.proposal.id} />
      )}
    </>
  );
}

function ReplyView({ reply }: { reply: StreamingReply }) {
  return (
    <>
      <StyledUserBubble>{reply.question}</StyledUserBubble>
      {reply.tools.map((t) => (
        <ToolLine key={t} label={t} />
      ))}
      {reply.content ? (
        <AnswerBubble content={reply.content} />
      ) : (
        <StyledToolLine role="status">
          <StyledSpinner aria-hidden="true" />
          respondendo…
        </StyledToolLine>
      )}
    </>
  );
}

function AnswerBubble({ content }: { content: string }) {
  return (
    <CoachBubble>
      {paragraphs(content).map((p, i) =>
        p.warn ? (
          <StyledWarnText key={i}>{renderBold(p.text)}</StyledWarnText>
        ) : (
          <span key={i}>{renderBold(p.text)}</span>
        ),
      )}
    </CoachBubble>
  );
}

function renderBold(text: string) {
  return boldSegments(text).map((s, i) => (s.bold ? <b key={i}>{s.text}</b> : <span key={i}>{s.text}</span>));
}

function ProposalView({
  proposal,
  onDecide,
  busy,
  workoutTitle,
}: {
  proposal: CoachProposal;
  onDecide: (id: string, confirm: boolean) => void;
  busy: boolean;
  workoutTitle?: string;
}) {
  if (proposal.status === "pending" || proposal.status === "applying") {
    return (
      <StyledProposal>
        <ConfirmCard
          label={swapCardLabel(workoutTitle)}
          before={proposal.before}
          after={proposal.after}
          busy={busy || proposal.status === "applying"}
          onKeep={() => onDecide(proposal.id, false)}
          onConfirm={() => onDecide(proposal.id, true)}
        />
        <StyledMuted>Vale para este treino nas próximas vezes também, não só hoje.</StyledMuted>
      </StyledProposal>
    );
  }
  const text =
    proposal.status === "applied"
      ? `Trocado: ${proposal.after}.`
      : proposal.status === "kept"
        ? `Mantido: ${proposal.before}.`
        : "Não deu para trocar. Faça pelo editor do treino.";
  return <StyledToolLine>{text}</StyledToolLine>;
}

function ToolLine({ label }: { label: string }) {
  return (
    <StyledToolLine>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 6L9 17l-5-5" />
      </svg>
      {label}
    </StyledToolLine>
  );
}

function NoticeView({ notice }: { notice: NonNullable<CoachNotice> }) {
  return (
    <CoachBubble>
      <StyledWarnText role="alert">{notice.message}</StyledWarnText>
    </CoachBubble>
  );
}

function CoachBubble({ children }: { children: React.ReactNode }) {
  return <StyledCoachBubble>{children}</StyledCoachBubble>;
}

const StyledHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
`;

const StyledHeading = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

const StyledTitle = styled.h2`
  margin: 0;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 30px;
  line-height: 1;
  text-transform: uppercase;
`;

const StyledContext = styled.div`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  color: var(--lu-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const StyledLayout = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  /* Sheet de 88dvh menos alça, cabeçalho e área segura: o campo fica fixo embaixo. */
  height: calc(88dvh - 140px - var(--safe-bottom, 0px));
  min-height: 320px;
`;

const StyledThread = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 4px;
`;

const StyledUserBubble = styled.div`
  align-self: flex-end;
  max-width: 78%;
  padding: 12px 14px;
  border-radius: 18px 18px 6px 18px;
  background: var(--lu-line);
  font-size: 16px;
  line-height: 1.4;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

const StyledCoachBubble = styled.div`
  align-self: flex-start;
  max-width: 92%;
  padding: 14px 16px;
  border-radius: 18px 18px 18px 6px;
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  font-size: 16px;
  line-height: 1.45;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-wrap: anywhere;
`;

const StyledWarnText = styled.span`
  color: var(--lu-warn);
  font-size: 14px;
  line-height: 1.4;
`;

const StyledWarnLine = styled.div`
  color: var(--lu-warn);
  font-size: 14px;
`;

const StyledMuted = styled.span`
  color: var(--lu-text-3);
  font-size: 13px;
  line-height: 1.4;
`;

const StyledToolLine = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--lu-font-mono);
  font-size: 11px;
  color: var(--lu-text-3);
`;

const spin = keyframes`
  to {
    transform: rotate(360deg);
  }
`;

const StyledSpinner = styled.span`
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid var(--lu-line-strong);
  border-top-color: var(--lu-brand);
  animation: ${spin} 0.8s linear infinite;
  @media (prefers-reduced-motion: reduce) {
    animation-duration: 2.4s;
  }
`;

const StyledProposal = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const StyledOffline = styled.div`
  padding: 10px 12px;
  border-radius: var(--lu-radius-md);
  background: var(--lu-warn-bg);
  color: var(--lu-warn);
  font-size: 14px;
  line-height: 1.4;
`;

const StyledPills = styled.div`
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scrollbar-width: none;
  flex-shrink: 0;
  &::-webkit-scrollbar {
    display: none;
  }
`;

const StyledPill = styled.button`
  flex-shrink: 0;
  height: 40px;
  padding: 0 14px;
  border-radius: var(--lu-radius-pill);
  border: 1px solid var(--lu-glass-border);
  background: var(--lu-surface);
  color: var(--lu-text);
  font-size: 14px;
  white-space: nowrap;
  &:disabled {
    opacity: 0.5;
  }
`;

const StyledComposer = styled.form`
  display: flex;
  gap: 10px;
  align-items: center;
  flex-shrink: 0;
`;

const StyledSrOnly = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
`;

const StyledInput = styled.input`
  flex: 1;
  min-width: 0;
  height: 52px;
  box-sizing: border-box;
  padding: 0 16px;
  border-radius: 14px;
  border: 1px solid var(--lu-line-strong);
  background: var(--lu-surface-2);
  color: var(--lu-text);
  /* 16 px: o iOS não dá zoom no campo. */
  font-size: 16px;
  &::placeholder {
    color: var(--lu-text-3);
  }
  &:disabled {
    opacity: 0.6;
  }
`;

const StyledSend = styled.button`
  width: 52px;
  height: 52px;
  flex-shrink: 0;
  border-radius: 14px;
  border: 0;
  background: var(--lu-brand);
  color: var(--lu-on-brand);
  display: flex;
  align-items: center;
  justify-content: center;
  &:disabled {
    opacity: 0.4;
  }
`;
