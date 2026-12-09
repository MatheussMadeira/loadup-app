"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import styled from "styled-components";

import { BackPill, Mono, PuPage, Text } from "@/components/punchup/ui";
import { usePunchupContent } from "@/hooks/usePunchup";

import { PrimaryLink } from "../components/common";

export default function CoachNotePage() {
  return (
    <Suspense fallback={null}>
      <CoachNote />
    </Suspense>
  );
}

/** Nota do treinador em tela cheia (ainda não desenhada: segue o card do Hub, em tamanho de leitura). */
function CoachNote() {
  const slug = useSearchParams()?.get("slug") ?? "";
  const session = usePunchupContent().data?.sessions.find((s) => s.slug === slug);
  const when = session?.coachNoteBy?.createdAt
    ? new Date(session.coachNoteBy.createdAt).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })
    : null;
  return (
    <PuPage $nav={false}>
      <BackPill label="Voltar" />
      <Mono $tone="box">
        Nota do treinador{session?.coachNoteBy?.via === "claude" ? " · via Claude" : ""}
        {when ? ` · ${when}` : ""}
      </Mono>
      {session && <Mono>{session.title}</Mono>}
      <Quote>{session?.coachNote || "Sem nota para esta sessão."}</Quote>
      {session && (
        <>
          <Text $muted $size={13}>
            O treinador ajusta as sessões e deixa notas pelo Claude. A nota fica nesta sessão até ele trocar.
          </Text>
          <PrimaryLink href={`/punchup/antes?slug=${session.slug}`}>Ver a sessão</PrimaryLink>
        </>
      )}
    </PuPage>
  );
}

const Quote = styled.blockquote`
  margin: 0;
  padding: 4px 0 4px 16px;
  border-left: 4px solid var(--lu-box);
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-style: italic;
  font-size: 28px;
  line-height: 1.15;
  color: var(--lu-text);
`;
