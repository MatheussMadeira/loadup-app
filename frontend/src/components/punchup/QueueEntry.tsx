"use client";

import Link from "next/link";
import styled from "styled-components";

import { usePunchupProgress } from "@/hooks/usePunchup";

import { PunchupGlove } from "./brand";

/**
 * Entrada do PunchUp na Fila (PU_EntradaFila): separador "Boxe", botão com o
 * sublogo, fora da rotação A–D.
 */
export function PunchupQueueEntry() {
  const p = usePunchupProgress().data;
  const sub = p?.next
    ? `PunchUp · ${p.next.isTest ? "prova" : `sessão ${Math.min(p.next.order, p.levelSessionCount)} de ${p.levelSessionCount}`} · ${p.levelLabel}`
    : "PunchUp";
  return (
    <Wrap>
      <div className="sep">
        <span>Boxe</span>
        <span className="line" aria-hidden="true" />
      </div>
      <Link href="/punchup" className="entry">
        <PunchupGlove size={40} />
        <span className="txt">
          <b>Boxe em casa</b>
          <span>{sub}</span>
        </span>
        <span className="chev" aria-hidden="true">
          ›
        </span>
      </Link>
      <div className="note">
        <b>Conta como dia de boxe.</b> <span>Fora da rotação A–D: não empurra a fila e segue as regras de intervalo com a musculação.</span>
      </div>
    </Wrap>
  );
}

const Wrap = styled.section`
  display: flex;
  flex-direction: column;
  gap: 12px;
  .sep {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 8px;
    font-family: var(--lu-font-mono);
    font-size: 12px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--lu-text-3);
  }
  .line {
    flex: 1;
    height: 1px;
    background: var(--lu-line);
  }
  .entry {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 72px;
    padding: 12px 16px;
    border-radius: var(--lu-radius-lg);
    background: var(--lu-surface);
    border: 1.5px solid var(--lu-box);
    color: var(--lu-text);
    text-decoration: none;
  }
  .txt {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    b {
      font-size: 17px;
    }
    span {
      font-size: 13px;
      color: var(--lu-text-2);
    }
  }
  .chev {
    font-size: 26px;
    color: var(--lu-box-text);
  }
  .note {
    padding: 14px 16px;
    border-radius: var(--lu-radius-lg);
    background: var(--lu-surface);
    border: 1px solid var(--lu-line);
    font-size: 15px;
    line-height: 1.4;
    span {
      color: var(--lu-text-2);
    }
  }
`;
