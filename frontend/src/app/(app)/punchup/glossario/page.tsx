"use client";

import { useState } from "react";
import styled from "styled-components";

import { Segmented } from "@/components/ui";
import { BackPill, Display, Mono, PuPage, Row, Text } from "@/components/punchup/ui";
import { PunchDiagram } from "@/components/punchup/visuals";
import { usePunchupContent, usePunchupProgress } from "@/hooks/usePunchup";
import { DEFENSE_LABEL } from "@/lib/punchup/combo";
import type { GlossaryEntry, GlossaryKind, PunchupStance } from "@/types/punchup";

import { LoadingState, OfflineEmpty } from "../components/common";

const TABS: Array<{ value: GlossaryKind; label: string }> = [
  { value: "punch", label: "Golpes" },
  { value: "defense", label: "Defesas" },
  { value: "exercise", label: "Exercícios" },
];

/** Glossário (PU_Glossario): golpes com diagrama (espelhado na guarda canhota), defesas e exercícios. */
export default function GlossaryPage() {
  const content = usePunchupContent();
  const progress = usePunchupProgress();
  const [tab, setTab] = useState<GlossaryKind>("punch");
  const [stance, setStance] = useState<PunchupStance | null>(null);
  const guard = stance ?? progress.data?.settings.stance ?? "orthodox";
  const items = (content.data?.glossary ?? []).filter((g) => g.kind === tab);
  const extra = content.data?.extraPunches ?? [];

  return (
    <PuPage>
      <BackPill label="Voltar" />
      <Display $size={48}>Glossário</Display>
      <Segmented ariaLabel="Seção do glossário" options={TABS} value={tab} onChange={setTab} />
      {tab === "punch" && (
        <Row $between>
          <Mono>Guarda</Mono>
          <div style={{ width: 220 }}>
            <Segmented
              ariaLabel="Guarda"
              options={[
                { value: "orthodox", label: "Destro" },
                { value: "southpaw", label: "Canhoto" },
              ]}
              value={guard}
              onChange={setStance}
            />
          </div>
        </Row>
      )}
      {!content.data ? (
        content.isError ? <OfflineEmpty /> : <LoadingState />
      ) : (
        <List>
          {items.map((g) => (
            <Entry key={g.id} g={g} stance={guard} />
          ))}
          {tab === "punch" &&
            (extra.length ? (
              <>
                <Mono>Além do 6 · definidos pelo treinador</Mono>
                {extra.map((p) => (
                  <li key={p.number} className="row">
                    <span className="num">{p.number}</span>
                    <span className="txt">
                      <strong>{p.name}</strong>
                      {p.description && <Text $muted $size={13}>{p.description}</Text>}
                    </span>
                  </li>
                ))}
              </>
            ) : (
              <Text $muted $size={13}>
                Golpes além do 6: quem define é o treinador. Quando ele definir, aparecem aqui e nos combos.
              </Text>
            ))}
        </List>
      )}
    </PuPage>
  );
}

function Entry({ g, stance }: { g: GlossaryEntry; stance: PunchupStance }) {
  const hand = g.hand === "lead" ? (stance === "orthodox" ? "mão esquerda (frente)" : "mão direita (frente)") : g.hand === "rear" ? (stance === "orthodox" ? "mão direita (trás)" : "mão esquerda (trás)") : null;
  return (
    <li>
      <details>
        <summary className="row">
          {g.kind === "punch" && g.token ? (
            <PunchDiagram token={g.token} stance={stance} />
          ) : g.kind === "defense" && g.token ? (
            <span className="def">{(DEFENSE_LABEL[g.token] ?? g.token).toUpperCase()}</span>
          ) : null}
          <span className="txt">
            {g.kind === "punch" && <Mono $tone="box">Golpe {g.token}</Mono>}
            <strong>{g.name}</strong>
            {hand && <Text $muted $size={13}>{hand}</Text>}
            {g.kind === "exercise" && g.equipment && g.equipment !== "none" && (
              <Text $muted $size={13}>
                {g.equipment === "rope" ? "Corda" : "Halter"}
              </Text>
            )}
          </span>
        </summary>
        <div className="more">
          <Text>{g.description}</Text>
          {g.cues.length > 0 && (
            <ul>
              {g.cues.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
          {g.commonMistakes?.length ? (
            <Text $muted $size={13}>
              Erros comuns: {g.commonMistakes.join("; ")}.
            </Text>
          ) : null}
          {g.kind === "exercise" &&
            (g.videoUrl ? (
              <a className="video" href={g.videoUrl} target="_blank" rel="noopener noreferrer">
                ▶ Vídeo de exemplo (abre o YouTube)
              </a>
            ) : (
              <span className="video off" aria-disabled="true">
                ▶ Vídeo de exemplo · links curados entram depois
              </span>
            ))}
        </div>
      </details>
    </li>
  );
}

const List = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  > li {
    border-radius: 18px;
    background: var(--lu-surface);
    border: 1px solid var(--lu-line);
  }
  > li.row {
    display: flex;
    gap: 12px;
    padding: 12px;
  }
  summary {
    list-style: none;
    cursor: pointer;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    min-height: 64px;
  }
  .txt {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  strong {
    font-size: 17px;
  }
  .def,
  .num {
    flex: none;
    min-width: 64px;
    height: 44px;
    padding: 0 8px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    background: var(--lu-box);
    color: var(--lu-on-box);
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: 17px;
  }
  .more {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 0 14px 14px;
    ul {
      margin: 0;
      padding-left: 18px;
      font-size: 15px;
      line-height: 1.5;
    }
  }
  .video {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 48px;
    border-radius: 14px;
    border: 1.5px dashed var(--lu-line-strong);
    color: var(--lu-text);
    text-decoration: none;
    font-weight: 600;
    font-size: 15px;
  }
  .video.off {
    color: var(--lu-text-3);
    font-weight: 500;
    font-size: 13px;
  }
`;
