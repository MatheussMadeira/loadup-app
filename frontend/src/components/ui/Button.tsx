"use client";

import { forwardRef } from "react";
import styled, { css } from "styled-components";

export type ButtonVariant = "primary" | "secondary" | "destructive" | "ghost";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** Ocupa a largura toda (padrão). */
  block?: boolean;
  busy?: boolean;
}

/**
 * Botões do sistema (SPEC): principal 56 px em display itálico caixa-alta,
 * um por tela; secundário 48 px com contorno; destrutivo em vermelho (quem
 * usa pede confirmação); ghost para ações de texto.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", block = true, busy = false, type = "button", children, disabled, ...rest },
  ref,
) {
  return (
    <StyledButton
      ref={ref}
      type={type}
      $variant={variant}
      $block={block}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy ? <Spinner aria-hidden="true" /> : null}
      {children}
    </StyledButton>
  );
});

const variants = {
  primary: css`
    height: var(--lu-button-h, 56px);
    border: 0;
    border-radius: var(--lu-radius-md);
    background: var(--lu-brand);
    color: var(--lu-on-brand);
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: 22px;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    &:hover:not(:disabled) {
      background: var(--lu-brand-hover);
    }
  `,
  secondary: css`
    height: 48px;
    border: 1px solid var(--lu-line-strong);
    border-radius: var(--lu-radius-md);
    background: transparent;
    color: var(--lu-text);
    font-family: var(--lu-font-body);
    font-weight: 600;
    font-size: 15px;
  `,
  destructive: css`
    height: 48px;
    border: 1px solid var(--lu-danger-line);
    border-radius: var(--lu-radius-md);
    background: var(--lu-danger-bg);
    color: var(--lu-danger-text);
    font-family: var(--lu-font-body);
    font-weight: 600;
    font-size: 15px;
  `,
  ghost: css`
    height: 44px;
    border: 0;
    border-radius: var(--lu-radius-md);
    background: transparent;
    color: var(--lu-brand-text);
    font-family: var(--lu-font-body);
    font-weight: 600;
    font-size: 15px;
  `,
};

const StyledButton = styled.button<{ $variant: ButtonVariant; $block: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 18px;
  width: ${({ $block }) => ($block ? "100%" : "auto")};
  cursor: pointer;
  transition:
    background var(--lu-dur-tap) var(--lu-ease),
    opacity var(--lu-dur-tap) var(--lu-ease),
    transform var(--lu-dur-tap) var(--lu-ease);
  -webkit-tap-highlight-color: transparent;
  ${({ $variant }) => variants[$variant]}

  /* Resposta tátil: encolhe ao tocar (some com reduced motion). */
  &:active:not(:disabled) {
    transform: scale(0.96);
  }
  @media (prefers-reduced-motion: reduce) {
    &:active:not(:disabled) {
      transform: none;
    }
  }
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  &:focus-visible {
    outline: 2px solid var(--lu-brand-text);
    outline-offset: 2px;
  }
`;

export const Spinner = styled.span`
  width: 18px;
  height: 18px;
  border-radius: 999px;
  border: 2.5px solid currentColor;
  border-right-color: transparent;
  animation: lu-spin 0.7s linear infinite;
  flex-shrink: 0;

  @keyframes lu-spin {
    to {
      transform: rotate(360deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    animation-duration: 2s;
  }
`;

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Obrigatório: botão só de ícone. */
  "aria-label": string;
  size?: number;
  glass?: boolean;
  tone?: "default" | "brand";
}

/** Botão redondo de ícone, 44 px por padrão; vidro só no que flutua. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { size = 44, glass = false, tone = "default", type = "button", className, ...rest },
  ref,
) {
  return (
    <StyledIconButton
      ref={ref}
      type={type}
      $size={size}
      $tone={tone}
      className={[glass ? "lu-glass" : "", className].filter(Boolean).join(" ") || undefined}
      $glass={glass}
      {...rest}
    />
  );
});

const StyledIconButton = styled.button<{ $size: number; $glass: boolean; $tone: "default" | "brand" }>`
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  min-width: 44px;
  min-height: 44px;
  flex-shrink: 0;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: ${({ $tone }) => ($tone === "brand" ? "var(--lu-brand-text)" : "var(--lu-text)")};
  -webkit-tap-highlight-color: transparent;
  transition: transform var(--lu-dur-tap) var(--lu-ease);
  ${({ $glass }) =>
    !$glass &&
    css`
      background: var(--lu-surface);
      border: 1px solid var(--lu-line);
    `}

  &:active:not(:disabled) {
    transform: scale(0.92);
  }
  @media (prefers-reduced-motion: reduce) {
    &:active:not(:disabled) {
      transform: none;
    }
  }
  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  &:focus-visible {
    outline: 2px solid var(--lu-brand-text);
    outline-offset: 2px;
  }
`;
