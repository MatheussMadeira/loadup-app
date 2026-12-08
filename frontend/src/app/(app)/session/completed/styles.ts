import styled, { css, keyframes } from "styled-components";

/* Os cinco efeitos da tela (BRIEF v2: equivalentes em CSS ao Spell UI),
   todos desligados com prefers-reduced-motion. */
const reduced = css`
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

/* 1. Gradiente animado no fundo: o brilho da marca respira e desliza. */
const drift = keyframes`
  0%   { transform: translate3d(-6%, 0, 0) scale(1); opacity: 0.14; }
  50%  { transform: translate3d(6%, 4%, 0) scale(1.08); opacity: 0.22; }
  100% { transform: translate3d(-6%, 0, 0) scale(1); opacity: 0.14; }
`;

export const Page = styled.main`
  position: relative;
  /* O layout já dá o topo seguro + 10 px; a tela sobe por baixo dele para o
     brilho chegar até a borda, e o conteúdo devolve esse espaço. */
  margin-top: calc(-1 * (var(--safe-top) + 10px));
  min-height: 100dvh;
  overflow: hidden;
  background: var(--lu-bg);
  color: var(--lu-text);
`;

export const Glow = styled.div`
  position: absolute;
  left: -80px;
  right: -80px;
  top: -260px;
  height: 520px;
  pointer-events: none;
  /* Mesmo brilho do design (Faísca a 18%), por opacidade: vale nos dois temas. */
  background: radial-gradient(closest-side, var(--lu-brand), transparent);
  opacity: 0.18;
  animation: ${drift} 9s var(--lu-ease) infinite;
  ${reduced}
`;

export const Content = styled.div`
  position: relative;
  box-sizing: border-box;
  max-width: 560px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: calc(var(--safe-top) + 40px) 20px calc(env(safe-area-inset-bottom, 0px) + 24px);
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

export const Hero = styled.header`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

export const HeroTitle = styled.h1`
  margin: 0;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 56px;
  line-height: 0.88;
  text-transform: uppercase;
  overflow-wrap: anywhere;
`;

export const Stats = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
`;

export const Stat = styled.div`
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-md);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

export const StatValue = styled.span`
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: 30px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

export const StatUnit = styled.span`
  font-size: 16px;
  color: var(--lu-text-2);
`;

export const StatLabel = styled.span<{ $tone?: "brand" | "warn" | "muted" }>`
  font-size: 12px;
  line-height: 1.3;
  color: ${({ $tone }) =>
    $tone === "brand" ? "var(--lu-brand-text)" : $tone === "warn" ? "var(--lu-warn)" : "var(--lu-text-2)"};
`;

export const RecordCard = styled.section`
  background: var(--lu-surface);
  border: 1.5px solid var(--lu-brand);
  border-radius: var(--lu-radius-lg);
  padding: 16px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

export const RecordText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

/* 2. Shimmer em "NOVO RECORDE": um brilho passa pelo texto. */
const shine = keyframes`
  from { background-position: 150% 0; }
  to   { background-position: -50% 0; }
`;

export const ShimmerLabel = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  letter-spacing: 0.1em;
  color: var(--lu-brand-text);
  background: linear-gradient(
      100deg,
      var(--lu-brand-text) 40%,
      var(--lu-text) 50%,
      var(--lu-brand-text) 60%
    )
    0 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: ${shine} 2.8s linear infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
    -webkit-text-fill-color: currentColor;
    background: none;
  }
`;

export const RecordName = styled.span`
  font-size: 15px;
  font-weight: 600;
`;

/* 3. Blur reveal no número do recorde. */
const reveal = keyframes`
  from { filter: blur(10px); opacity: 0; transform: translateY(6px); }
  to   { filter: blur(0); opacity: 1; transform: none; }
`;

export const RecordValue = styled.div`
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: 36px;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  animation: ${reveal} 900ms var(--lu-ease) 250ms both;
  ${reduced}
`;

export const CheckIn = styled.form`
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-lg);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

export const CheckInHead = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;

  strong {
    font-size: 16px;
    font-weight: 700;
  }
  span {
    font-size: 12px;
    color: var(--lu-text-2);
  }
`;

export const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

export const FieldHead = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 14px;
`;

export const FieldValue = styled.span<{ $empty: boolean }>`
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: 22px;
  line-height: 1;
  min-width: 2ch;
  text-align: right;
  font-variant-numeric: tabular-nums;
  color: ${({ $empty }) => ($empty ? "var(--lu-text-3)" : "var(--lu-text)")};
`;

const thumb = css`
  width: 28px;
  height: 28px;
  border-radius: 999px;
  background: var(--lu-brand);
  border: 3px solid var(--lu-bg);
  box-sizing: border-box;
`;

export const Range = styled.input<{ $untouched: boolean }>`
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 32px;
  margin: 0;
  background: transparent;
  cursor: pointer;

  &::-webkit-slider-runnable-track {
    height: 8px;
    border-radius: 4px;
    background: var(--lu-line-strong);
  }
  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    ${thumb}
    margin-top: -10px;
    opacity: ${({ $untouched }) => ($untouched ? 0.45 : 1)};
  }
  &::-moz-range-track {
    height: 8px;
    border-radius: 4px;
    background: var(--lu-line-strong);
  }
  &::-moz-range-thumb {
    ${thumb}
    opacity: ${({ $untouched }) => ($untouched ? 0.45 : 1)};
  }
  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
    border-radius: 8px;
  }
`;

/* 5. Checkbox animado ("teve boxe"): o traço do check se desenha. */
const draw = keyframes`
  from { stroke-dashoffset: 18; }
  to   { stroke-dashoffset: 0; }
`;

export const CheckLabel = styled.label`
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  font-size: 14px;
  cursor: pointer;
  position: relative;

  input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }
`;

export const CheckBox = styled.span<{ $checked: boolean }>`
  flex: 0 0 auto;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  border: 2px solid ${({ $checked }) => ($checked ? "var(--lu-brand)" : "var(--lu-line-strong)")};
  background: ${({ $checked }) => ($checked ? "var(--lu-brand)" : "transparent")};
  color: var(--lu-on-brand);
  transition:
    background var(--lu-dur-tap) var(--lu-ease),
    border-color var(--lu-dur-tap) var(--lu-ease),
    transform var(--lu-dur-tap) var(--lu-ease);

  input:focus-visible + & {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }
  ${CheckLabel}:active & {
    transform: scale(0.9);
  }

  path {
    stroke-dasharray: 18;
    animation: ${draw} 320ms var(--lu-ease) both;
    ${reduced}
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const Hint = styled.p`
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--lu-text-2);
`;

export const Actions = styled.div`
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

/* 4. Botão com brilho em "Finalizar treino": um reflexo atravessa o botão. */
const sweep = keyframes`
  0%, 55% { transform: translateX(-120%) skewX(-20deg); }
  100%    { transform: translateX(260%) skewX(-20deg); }
`;

export const RichButton = styled.button`
  position: relative;
  overflow: hidden;
  width: 100%;
  height: var(--lu-button-h, 56px);
  border: 0;
  border-radius: var(--lu-radius-md);
  background: var(--lu-brand);
  color: var(--lu-on-brand);
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 22px;
  text-transform: uppercase;
  cursor: pointer;
  box-shadow: 0 8px 28px -10px var(--lu-brand);
  transition: transform var(--lu-dur-tap) var(--lu-ease), background var(--lu-dur-tap) var(--lu-ease);

  &::after {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 40%;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.55), transparent);
    animation: ${sweep} 3.2s var(--lu-ease) infinite;
    pointer-events: none;
  }
  &:hover {
    background: var(--lu-brand-hover);
  }
  &:active {
    transform: scale(0.98);
  }
  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
  &:focus-visible {
    outline: 2px solid var(--lu-text);
    outline-offset: 3px;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
    &::after {
      animation: none;
      display: none;
    }
  }
`;

export const LinkRow = styled.div`
  display: flex;
  justify-content: center;
  gap: 4px;
`;

export const ExerciseBlock = styled.div`
  padding: 12px 0;
  border-bottom: 1px solid var(--lu-line);
  display: flex;
  flex-direction: column;
  gap: 6px;

  &:last-child {
    border-bottom: 0;
  }
  strong {
    font-size: 15px;
    font-weight: 600;
  }
`;

export const SetLine = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 14px;
  color: var(--lu-text-2);

  span:last-child {
    font-family: var(--lu-font-mono);
    color: var(--lu-text);
    font-variant-numeric: tabular-nums;
  }
`;
