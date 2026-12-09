"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";

interface GlassSheetProps {
  open: boolean;
  onClose: () => void;
  /** Título visível (ou só para leitores de tela com hideTitle). */
  title: string;
  hideTitle?: boolean;
  /** Vidro mais opaco para muito texto (Coach). */
  strong?: boolean;
  /** Cabeçalho no lugar do título padrão (ex.: contexto do Coach). */
  header?: React.ReactNode;
  children: React.ReactNode;
  /** Sem fundo escurecido (o Timer deixa ver a Execução). */
  dimmed?: boolean;
  /** Fecha ao tocar fora (padrão: sim). */
  dismissible?: boolean;
  maxHeight?: string;
}

const CLOSE_DISTANCE = 96;

/**
 * Sheet de vidro (SPEC): raio 32 no topo, alça 40×5. Fecha arrastando para
 * baixo, tocando fora (se dismissible) ou com Esc; sem botão de fechar. A
 * alça é um botão para teclado/leitor de tela (Enter/Espaço fecham); o toque
 * nela não fecha, para não fechar por engano ao começar a arrastar.
 * Sem backdrop-filter, cai no fundo sólido.
 */
export function GlassSheet({
  open,
  onClose,
  title,
  hideTitle,
  strong,
  header,
  children,
  dimmed = true,
  dismissible = true,
  maxHeight = "88dvh",
}: GlassSheetProps) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const onPointerDown = (e: React.PointerEvent) => {
    dragStart.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (dragStart.current === null) return;
    setDragY(Math.max(0, e.clientY - dragStart.current));
  };
  const onPointerUp = () => {
    if (dragStart.current === null) return;
    dragStart.current = null;
    if (dragY > CLOSE_DISTANCE) onClose();
    setDragY(0);
  };

  return createPortal(
    <StyledLayer>
      <StyledBackdrop $dimmed={dimmed} onClick={dismissible ? onClose : undefined} aria-hidden="true" />
      <StyledSheet
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`lu-glass${strong ? " lu-glass--strong" : ""}`}
        style={{
          maxHeight,
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          transition: dragY ? "none" : undefined,
        }}
      >
        <StyledGrab
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <SheetHandle title={title} onClose={onClose} />
          {header ?? (
            <StyledHeader $hidden={!!hideTitle}>
              <StyledTitle id={titleId}>{title}</StyledTitle>
            </StyledHeader>
          )}
          {header && (
            <StyledSrOnly id={titleId}>{title}</StyledSrOnly>
          )}
        </StyledGrab>
        <StyledBody>{children}</StyledBody>
      </StyledSheet>
    </StyledLayer>,
    document.body,
  );
}

/** Clique vindo do teclado (Enter/Espaço tem detail 0); toque e mouse não. */
export const isKeyboardClick = (detail: number) => detail === 0;

/** Alça da sheet: botão só para teclado e leitor de tela; o dedo arrasta. */
export function SheetHandle({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <StyledHandleButton
      type="button"
      aria-label={title ? `Fechar: ${title}` : "Fechar"}
      onClick={(e) => {
        if (isKeyboardClick(e.detail)) onClose();
      }}
    >
      <StyledHandle aria-hidden="true" />
    </StyledHandleButton>
  );
}

const StyledLayer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
`;

const StyledBackdrop = styled.div<{ $dimmed: boolean }>`
  position: absolute;
  inset: 0;
  background: ${({ $dimmed }) => ($dimmed ? "rgba(0, 0, 0, 0.45)" : "transparent")};
  animation: lu-fade var(--lu-dur-sheet) var(--lu-ease);
  @keyframes lu-fade {
    from {
      opacity: 0;
    }
  }
`;

const StyledSheet = styled.div`
  position: relative;
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  border-radius: var(--lu-radius-sheet) var(--lu-radius-sheet) 0 0;
  border-bottom: 0 !important;
  display: flex;
  flex-direction: column;
  padding-bottom: calc(var(--safe-bottom, 0px) + 20px);
  outline: none;
  color: var(--lu-text);
  transition: transform var(--lu-dur-sheet) var(--lu-ease);
  animation: lu-sheet-in var(--lu-dur-sheet) var(--lu-ease);

  &.lu-glass--strong {
    background: var(--lu-glass-fallback);
  }
  @supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    &.lu-glass--strong {
      background: var(--lu-glass-bg-strong);
    }
  }

  @keyframes lu-sheet-in {
    from {
      transform: translateY(100%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const StyledGrab = styled.div`
  touch-action: none;
  padding: 10px 20px 0;
  flex-shrink: 0;
`;

const StyledHandleButton = styled.button`
  display: block;
  width: 72px;
  height: 24px;
  margin: -6px auto 2px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  cursor: grab;
  -webkit-tap-highlight-color: transparent;

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }
`;

const StyledHandle = styled.span`
  display: block;
  width: 40px;
  height: 5px;
  border-radius: 999px;
  background: var(--lu-line-strong);
  margin: 0 auto;
`;

const StyledHeader = styled.div<{ $hidden: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
  ${({ $hidden }) => ($hidden ? "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);" : "")}
`;

const StyledTitle = styled.h2`
  margin: 0;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 26px;
  line-height: 1;
  text-transform: uppercase;
`;

const StyledSrOnly = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
`;

const StyledBody = styled.div`
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 8px 20px 0;
  min-height: 0;
`;
