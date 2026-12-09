"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styled from "styled-components";

import { TAB_INDICATOR_SPRING } from "@/lib/motion";
import { activeTab, isWorkoutMode, NAV_TABS } from "@/lib/navigation";

function TabIcon({ href }: { href: string }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (href) {
    case "/home":
      return (
        <svg {...common}>
          <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
        </svg>
      );
    case "/queue":
      return (
        <svg {...common}>
          <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
        </svg>
      );
    case "/progress":
      return (
        <svg {...common}>
          <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );
  }
}

/**
 * Barra de navegação. No desktop: pílula de vidro flutuante (SPEC: 24 px do
 * fundo, 16 px das laterais, 68 px). No celular (toque) e no PWA: base
 * colada ao fim da tela, largura inteira, com o espaço da barrinha do
 * iPhone (safe-area) por dentro. Some no modo treino.
 */
export default function BottomNavBar() {
  const pathname = usePathname();
  if (isWorkoutMode(pathname)) return null;
  const current = activeTab(pathname);
  return (
    <StyledNav aria-label="Navegação principal" className="lu-glass">
      {NAV_TABS.map((tab) => {
        const active = current === tab.href;
        return (
          <StyledTab key={tab.href} href={tab.href} aria-current={active ? "page" : undefined} $active={active}>
            {/* Indicador que desliza de uma aba para a outra (layoutId). */}
            {active && <StyledIndicator layoutId="nav-active" transition={TAB_INDICATOR_SPRING} aria-hidden="true" />}
            <TabIcon href={tab.href} />
            <span>{tab.label}</span>
          </StyledTab>
        );
      })}
    </StyledNav>
  );
}

const StyledNav = styled.nav`
  position: fixed;
  left: 16px;
  right: 16px;
  bottom: calc(var(--safe-bottom) + 24px);
  height: 68px;
  max-width: 528px;
  margin: 0 auto;
  border-radius: var(--lu-radius-pill);
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: center;
  padding: 0 6px;
  z-index: 100;
  transform: translateZ(0);

  /* Celular e PWA: colada no fim da tela. "&&" vence o "border" do .lu-glass. */
  @media (pointer: coarse) {
    && {
      left: 0;
      right: 0;
      bottom: 0;
      max-width: none;
      height: auto;
      padding: 6px 8px max(var(--safe-bottom), 8px);
      border-radius: 24px 24px 0 0;
      border-bottom-width: 0;
      border-left-width: 0;
      border-right-width: 0;
    }
    /* PWA no iPhone (tela inicial): a área visível às vezes termina antes do
       fim da tela e sobra uma faixa embaixo da barra. A barra continua para
       baixo com o mesmo fundo, então nunca aparece fresta (no site não muda nada,
       porque essa parte fica fora da tela). */
    &::after {
      content: "";
      position: absolute;
      left: 0;
      right: 0;
      top: 100%;
      height: 120px;
      /* Mesmo vidro da barra (cor e desfoque). */
      background: inherit;
      -webkit-backdrop-filter: inherit;
      backdrop-filter: inherit;
      pointer-events: none;
    }
  }
`;

const StyledIndicator = styled(motion.span)`
  position: absolute;
  inset: 0;
  border-radius: var(--lu-radius-pill);
  background: color-mix(in srgb, var(--lu-brand) 14%, transparent);
  z-index: -1;
`;

const StyledTab = styled(Link)<{ $active: boolean }>`
  position: relative;
  isolation: isolate;
  height: 56px;
  margin: 0 2px;
  border-radius: var(--lu-radius-pill);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  text-decoration: none;
  min-width: 0;
  color: ${({ $active }) => ($active ? "var(--lu-brand-text)" : "var(--lu-text-nav)")};
  font-family: var(--lu-font-body);
  /* Tamanho fixo: o texto cabe na pílula do indicador ("Progresso" é o mais longo). */
  font-size: 11px;
  line-height: 1;
  font-weight: 600;
  letter-spacing: 0.01em;

  span {
    max-width: 100%;
    padding: 0 4px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  transition: color var(--lu-dur-tap) var(--lu-ease);
  -webkit-tap-highlight-color: transparent;

  &:active svg {
    transform: scale(0.9);
  }
  svg {
    transition: transform var(--lu-dur-tap) var(--lu-ease);
  }

  &:focus-visible {
    outline: 2px solid var(--lu-brand-text);
    outline-offset: 2px;
  }
`;
