"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import styled from "styled-components";

import { BackPill, BigCheck, Display, Mono, PuCard, PuPage, Row, Text, ToggleChip, WarnIcon } from "@/components/punchup/ui";
import { BlockTimeline } from "@/components/punchup/visuals";
import { drainSoon, queuePunchupStart, usePunchupContent, usePunchupPrecheck, usePunchupProgress } from "@/hooks/usePunchup";
import { todayIso } from "@/lib/formatDate";
import { getPunchupAudio } from "@/lib/punchup/audio";
import { getPunchupVoice } from "@/lib/punchup/voice";
import { blockSeconds, LEVEL_LABEL, resolveBlocks, templateMap } from "@/lib/punchup/plan";
import { isStaleRun, loadRun, newRun, PunchupRun, saveRun } from "@/lib/punchup/run";
import { newClientId } from "@/lib/recordQueue";
import { tokenStorage } from "@/lib/tokenStorage";
import type { PunchupEquipment } from "@/types/punchup";

import { LoadingState, OfflineEmpty, PrimaryButton, SecondaryButton } from "../components/common";

export default function PunchupBeforePage() {
  return (
    <Suspense fallback={null}>
      <Before />
    </Suspense>
  );
}

/**
 * Antes do treino (PU_Antes): blocos proporcionais aos minutos, equipamento,
 * versão curta, avisos (dias de boxe, véspera de perna, duas no dia) que
 * sugerem a versão curta, e "Começar aquecimento".
 */
function Before() {
  const router = useRouter();
  const slug = useSearchParams()?.get("slug") ?? null;
  const content = usePunchupContent();
  const progress = usePunchupProgress();
  const session = content.data?.sessions.find((s) => s.slug === slug);

  const [equipment, setEquipment] = useState<PunchupEquipment[] | null>(null);
  const [short, setShort] = useState(false);
  const [pending, setPending] = useState<PunchupRun | null>(null);
  const precheck = usePunchupPrecheck(slug, short);

  useEffect(() => {
    const run = loadRun(tokenStorage.getUserId());
    if (run && run.stage !== "finish" && !isStaleRun(run, Date.now())) setPending(run);
  }, []);

  const savedEquipment = progress.data?.settings.equipment;
  const eq = useMemo<PunchupEquipment[]>(() => equipment ?? savedEquipment ?? ["rope"], [equipment, savedEquipment]);
  const templates = useMemo(() => templateMap(content.data?.templates ?? []), [content.data]);
  const blocks = useMemo(() => (session ? resolveBlocks(session, { short, equipment: eq }) : []), [session, short, eq]);

  if (!content.data) {
    return (
      <PuPage $nav={false}>
        <BackPill label="Voltar" />
        {content.isError ? <OfflineEmpty /> : <LoadingState />}
      </PuPage>
    );
  }
  if (!session) {
    return (
      <PuPage $nav={false}>
        <BackPill href="/punchup" label="PunchUp" />
        <PuCard $dashed>
          <Text>Sessão não encontrada.</Text>
        </PuCard>
      </PuPage>
    );
  }

  const minutes = short ? session.estimates.short.minutes : session.estimates.full.minutes;
  const warnings = precheck.data?.warnings ?? [];
  const suggestShort = !!precheck.data?.suggestShort && !short;

  const toggle = (item: PunchupEquipment) =>
    setEquipment(eq.includes(item) ? eq.filter((e) => e !== item) : [...eq, item]);

  const start = async () => {
    const userId = tokenStorage.getUserId();
    if (!userId) return;
    // Dentro do toque: libera o som (e a voz no iOS) para o treino todo.
    void getPunchupAudio().unlock();
    if (progress.data?.settings.voice !== false) getPunchupVoice().say("Bom treino");
    const clientId = newClientId();
    const run = newRun(
      {
        userId,
        clientId,
        slug: session.slug,
        level: session.level,
        isTest: session.isTest,
        title: session.title,
        short,
        equipment: eq,
        date: todayIso(),
      },
      blocks,
      Date.now(),
    );
    saveRun(run);
    await queuePunchupStart(clientId, {
      slug: session.slug,
      short,
      equipment: eq,
      date: run.date,
      startedAt: new Date(run.startedAt).toISOString(),
    });
    drainSoon();
    router.push("/punchup/treino");
  };

  return (
    <Page $nav={false}>
      <BackPill label="Voltar" />
      <div className="head">
        <Mono>
          {session.isTest ? "Prova" : `Sessão ${session.order}`} · {LEVEL_LABEL[session.level]}
        </Mono>
        <Display $size={48}>{session.title}</Display>
        <Text $muted>{session.theme}</Text>
      </div>

      {pending && (
        <PuCard $accent>
          <Mono $tone="box">Treino em andamento</Mono>
          <Text>{pending.title}: continue de onde parou ou descarte para começar este.</Text>
          <Row>
            <SecondaryButton onClick={() => router.push("/punchup/treino")}>Continuar</SecondaryButton>
            <SecondaryButton
              $tone="danger"
              onClick={() => {
                saveRun(null);
                setPending(null);
              }}
            >
              <WarnIcon size={16} /> Descartar
            </SecondaryButton>
          </Row>
        </PuCard>
      )}

      {warnings.length > 0 && (
        <Warn role="status">
          {warnings.map((w) => (
            <p key={w.code}>
              <WarnIcon size={18} />
              <span>{w.message}</span>
            </p>
          ))}
          {suggestShort && (
            <SecondaryButton $tone="warn" onClick={() => setShort(true)}>
              Fazer a versão curta (~{session.estimates.short.minutes} min)
            </SecondaryButton>
          )}
        </Warn>
      )}

      <PuCard>
        <Row $between>
          <Mono>Blocos</Mono>
          <Mono $tone="text">≈ {minutes} min</Mono>
        </Row>
        <BlockTimeline blocks={blocks} templates={templates} height={36} numbered />
        <ol className="blocks">
          {blocks.map((b, i) => (
            <li key={i}>
              <span className="n">{i + 1}</span>
              <span className="t">
                {b.title}
                {b.rounds ? ` · ${b.rounds.length} rounds` : b.laps && b.laps > 1 ? ` · ${b.laps} voltas` : ""}
              </span>
              <span className="m">{Math.max(1, Math.round(blockSeconds(b, templates) / 60))} min</span>
            </li>
          ))}
        </ol>
        {short && <Text $muted $size={13}>Versão curta: sem o circuito, com os rounds escolhidos pelo treinador.</Text>}
        {!short && session.blocks.some((b) => b.kind === "shadow") && (
          <Link href={`/punchup/editor?slug=${session.slug}&block=${session.blocks.findIndex((b) => b.kind === "shadow")}`} className="inline-link">
            Editar os rounds de shadow ›
          </Link>
        )}
      </PuCard>

      <div className="section">
        <Mono>Equipamento</Mono>
        <Row $gap={8} $wrap role="group" aria-label="Equipamento">
          <ToggleChip $on={eq.includes("rope")} aria-pressed={eq.includes("rope")} onClick={() => toggle("rope")}>
            Corda
          </ToggleChip>
          <ToggleChip $on={eq.includes("dumbbell")} aria-pressed={eq.includes("dumbbell")} onClick={() => toggle("dumbbell")}>
            Halter
          </ToggleChip>
          <ToggleChip $on={eq.length === 0} aria-pressed={eq.length === 0} onClick={() => setEquipment([])}>
            Nada
          </ToggleChip>
        </Row>
      </div>

      <BigCheck checked={short} onChange={() => setShort(!short)} label={`Versão curta, cerca de ${session.estimates.short.minutes} minutos`}>
        <span>
          <strong>Versão curta</strong> · ~{session.estimates.short.minutes} min
        </span>
      </BigCheck>

      <Text $muted $size={13}>
        Conta como dia de boxe. O PunchUp substitui um boxe da academia perdido, não entra a mais.
      </Text>

      <Row $between>
        <Link href="/punchup/glossario" className="inline-link">
          Glossário dos golpes ›
        </Link>
        {session.coachNote && (
          <Link href={`/punchup/nota?slug=${session.slug}`} className="inline-link">
            Nota do treinador ›
          </Link>
        )}
      </Row>

      <PrimaryButton onClick={() => void start()}>Começar aquecimento</PrimaryButton>
    </Page>
  );
}

const Warn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 18px;
  background: var(--lu-warn-bg);
  border: 1px solid var(--lu-warn);
  p {
    margin: 0;
    display: flex;
    gap: 8px;
    font-size: 15px;
    line-height: 1.4;
    color: var(--lu-text);
    svg {
      flex: none;
      color: var(--lu-warn);
      margin-top: 2px;
    }
  }
`;

const Page = styled(PuPage)`
  & {
    .head {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .section {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .blocks {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
      li {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 15px;
      }
      .n {
        width: 24px;
        height: 24px;
        border-radius: 7px;
        display: grid;
        place-items: center;
        background: var(--lu-surface-2);
        font-family: var(--lu-font-mono);
        font-size: 11px;
      }
      .t {
        flex: 1;
      }
      .m {
        color: var(--lu-text-2);
        font-size: 13px;
      }
    }
  }
`;
