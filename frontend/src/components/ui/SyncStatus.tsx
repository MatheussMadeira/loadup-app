"use client";

import styled, { css } from "styled-components";

import { useOfflineSyncState } from "@/context/OfflineSyncContext";
import { SyncStatusKind, syncStatusOf } from "@/lib/syncStatus";

/** Pílula de sincronização (SPEC): sempre visível no topo da Execução. */
export function SyncStatus() {
  const sync = useOfflineSyncState();
  const { kind, label } = syncStatusOf(sync);

  const icon =
    kind === "saved" ? (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--lu-brand-text)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 12l5 5 9-10" />
      </svg>
    ) : kind === "offline" ? (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <path d="M2 8.8a15 15 0 0 1 4.2-2.6M9.5 5.2A15 15 0 0 1 22 8.8M5 12.5a10 10 0 0 1 3-1.8M16 10.6a10 10 0 0 1 3 1.9M8.5 16a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" />
      </svg>
    ) : kind === "syncing" ? (
      <StyledSpin aria-hidden="true" />
    ) : (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
        <path d="M12 8v5M12 16.5h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      </svg>
    );

  if (kind === "failed") {
    return (
      <StyledPill as="button" type="button" $kind={kind} onClick={sync.retry} aria-live="polite">
        {icon}
        <span>{label}</span>
      </StyledPill>
    );
  }
  return (
    <StyledPill role="status" aria-live="polite" $kind={kind}>
      {icon}
      <span>{label}</span>
    </StyledPill>
  );
}

const tones: Record<SyncStatusKind, ReturnType<typeof css>> = {
  saved: css`
    background: var(--lu-surface-2);
    color: var(--lu-text);
  `,
  offline: css`
    background: var(--lu-warn-bg);
    color: var(--lu-warn);
  `,
  syncing: css`
    background: var(--lu-data-bg);
    color: var(--lu-data);
  `,
  failed: css`
    background: var(--lu-danger-bg);
    color: var(--lu-danger-text);
    border: 1px solid var(--lu-danger-line);
    cursor: pointer;
  `,
};

const StyledPill = styled.div<{ $kind: SyncStatusKind }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  min-width: 0;
  max-width: 220px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  font-family: var(--lu-font-body);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  ${({ $kind }) => tones[$kind]}

  span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

const StyledSpin = styled.span`
  width: 12px;
  height: 12px;
  border-radius: 999px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  animation: lu-spin 0.8s linear infinite;
  flex-shrink: 0;
  @keyframes lu-spin {
    to {
      transform: rotate(360deg);
    }
  }
`;
