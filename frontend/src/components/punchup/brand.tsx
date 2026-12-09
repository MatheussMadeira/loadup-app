"use client";

import styled from "styled-components";

/**
 * Sublogo do PunchUp (caminho A, luva): o paralelogramo do Loadup em carmim
 * com a luva em branco e as três barras do Loadup subindo no punho.
 */
export function PunchupGlove({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d="M16 6H60L48 58H4Z" fill="var(--lu-box)" />
      <g fill="#FFFFFF" stroke="var(--lu-box)" strokeWidth="2" transform="translate(7.5,0) skewX(-13)">
        <path d="M24 36 V20 C24 12 30 9 36 9 C44 9 48 14 48 22 V36 Z" />
        <rect x="17.5" y="21" width="11" height="17" rx="5.5" />
        <rect x="22.5" y="35" width="24" height="16" rx="3" />
      </g>
      <g fill="var(--lu-box)">
        <polygon points="23.6,49 27.2,49 28.3,44.4 24.7,44.4" />
        <polygon points="29.6,49 33.2,49 35,41.4 31.4,41.4" />
        <polygon points="35.6,49 39.2,49 41.7,38.4 38.1,38.4" />
      </g>
    </svg>
  );
}

/** Símbolo do Loadup (sempre em limão: é a volta para o app). */
export function LoadupSymbol({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M16 6H60L48 58H4Z" fill="#D4FF3A" />
      <g fill="#0A0A0B">
        <polygon points="13,48 20,48 22.3,38 15.3,38" />
        <polygon points="24,48 31,48 35.1,30 28.1,30" />
        <polygon points="35,48 42,48 48.5,20 41.5,20" />
      </g>
    </svg>
  );
}

/** "PUNCH" + "UP" (o UP em box-text). */
export function PunchupWordmark({ size = 28 }: { size?: number }) {
  return (
    <StyledWordmark style={{ fontSize: size }}>
      <PunchupGlove size={Math.round(size * 1.15)} />
      <span>
        PUNCH<em>UP</em>
      </span>
    </StyledWordmark>
  );
}

const StyledWordmark = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  line-height: 1;
  letter-spacing: -0.01em;
  color: var(--lu-text);
  em {
    font-style: italic;
    color: var(--lu-box-text);
  }
`;
