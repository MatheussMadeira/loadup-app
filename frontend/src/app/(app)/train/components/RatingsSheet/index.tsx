"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import styled, { keyframes } from "styled-components";

import { useScrollLock } from "@/hooks/useScrollLock";
import { SessionRatings } from "@/types";

interface RatingsSheetProps {
  /** Boxe registrado hoje: a nota do boxe já vem aberta. */
  boxingToday?: boolean;
  busy?: boolean;
  onSubmit: (ratings: SessionRatings) => void;
  onCancel: () => void;
}

const SCALE = Array.from({ length: 11 }, (_, i) => i);

const FIELDS: Array<{ key: keyof SessionRatings; label: string; hint: string }> = [
  { key: "effort", label: "Esforço", hint: "0 = leve · 10 = no limite" },
  { key: "sleep", label: "Sono", hint: "Como você dormiu esta noite" },
  { key: "boxing", label: "Boxe", hint: "Como foi o boxe de hoje" },
];

/**
 * As três notas do modo programa ao concluir (0–10). Todas são opcionais; a
 * do boxe só vale se houve boxe. Duas notas de boxe ≤ 5 seguidas geram o
 * aviso de cortar o circuito do C.
 */
export default function RatingsSheet({ boxingToday = false, busy = false, onSubmit, onCancel }: RatingsSheetProps) {
  const [mounted, setMounted] = useState(false);
  const [ratings, setRatings] = useState<SessionRatings>({});
  const [didBoxing, setDidBoxing] = useState(boxingToday);

  useEffect(() => setMounted(true), []);
  useScrollLock();

  if (!mounted) return null;

  const set = (key: keyof SessionRatings, value: number) =>
    setRatings((r) => ({ ...r, [key]: r[key] === value ? undefined : value }));

  const submit = () => {
    const { boxing, ...rest } = ratings;
    const clean = Object.fromEntries(
      Object.entries({ ...rest, ...(didBoxing && boxing !== undefined && { boxing }) }).filter(
        ([, v]) => v !== undefined,
      ),
    ) as SessionRatings;
    onSubmit(clean);
  };

  return createPortal(
    <>
      <Backdrop onClick={busy ? undefined : onCancel} />
      <Sheet role="dialog" aria-label="Notas do treino">
        <Title>Como foi o treino?</Title>
        {FIELDS.map((field) => {
          if (field.key === "boxing" && !didBoxing) {
            return (
              <LinkBtn key={field.key} type="button" onClick={() => setDidBoxing(true)}>
                + Fiz boxe hoje: dar nota
              </LinkBtn>
            );
          }
          return (
            <Field key={field.key}>
              <FieldHead>
                <FieldLabel>{field.label}</FieldLabel>
                <FieldHint>{field.hint}</FieldHint>
              </FieldHead>
              <Scale role="radiogroup" aria-label={field.label}>
                {SCALE.map((n) => (
                  <ScaleBtn
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={ratings[field.key] === n}
                    $selected={ratings[field.key] === n}
                    onClick={() => set(field.key, n)}
                  >
                    {n}
                  </ScaleBtn>
                ))}
              </Scale>
            </Field>
          );
        })}
        <Actions>
          <Secondary type="button" onClick={() => onSubmit({})} disabled={busy}>
            Sem notas
          </Secondary>
          <Primary type="button" onClick={submit} disabled={busy}>
            {busy ? "Concluindo..." : "Concluir treino"}
          </Primary>
        </Actions>
      </Sheet>
    </>,
    document.body,
  );
}

const slideUp = keyframes`
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
`;

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
  z-index: 999;
`;

const Sheet = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  max-width: 480px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px 20px 40px;
  background: ${({ theme }) => theme.colors.surfaceElevated};
  border-top: 1px solid ${({ theme }) => theme.colors.outlineVariant};
  border-radius: 24px 24px 0 0;
  box-shadow: 0 -8px 40px rgba(0, 0, 0, 0.4);
  z-index: 1000;
  animation: ${slideUp} 320ms cubic-bezier(0.16, 1, 0.3, 1);
`;

const Title = styled.h2`
  font-family: "Barlow Condensed", sans-serif;
  font-size: 22px;
  font-weight: 900;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.onSurface};
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const FieldHead = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
`;

const FieldLabel = styled.span`
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.onSurface};
`;

const FieldHint = styled.span`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.onSurfaceMuted};
`;

const Scale = styled.div`
  display: grid;
  grid-template-columns: repeat(11, 1fr);
  gap: 4px;
`;

const ScaleBtn = styled.button<{ $selected: boolean }>`
  height: 36px;
  border: 1px solid
    ${({ theme, $selected }) => ($selected ? theme.colors.primary : theme.colors.outlineVariant)};
  border-radius: ${({ theme }) => theme.borderRadius.inner};
  background: ${({ theme, $selected }) => ($selected ? theme.colors.primary : theme.colors.surface)};
  color: ${({ theme, $selected }) => ($selected ? theme.colors.onPrimary : theme.colors.onSurface)};
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
`;

const LinkBtn = styled.button`
  align-self: flex-start;
  padding: 0;
  border: none;
  background: none;
  color: ${({ theme }) => theme.colors.primary};
  font: inherit;
  font-weight: 600;
  cursor: pointer;
`;

const Actions = styled.div`
  display: flex;
  gap: 10px;
`;

const Secondary = styled.button`
  height: 52px;
  padding: 0 20px;
  border: 1.5px solid ${({ theme }) => theme.colors.outlineVariant};
  border-radius: ${({ theme }) => theme.borderRadius.pill};
  background: transparent;
  color: ${({ theme }) => theme.colors.onSurfaceMuted};
  font-family: "Barlow Condensed", sans-serif;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
`;

const Primary = styled.button`
  flex: 1;
  height: 52px;
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius.pill};
  background: ${({ theme }) => theme.colors.primary};
  color: ${({ theme }) => theme.colors.onPrimary};
  font-family: "Barlow Condensed", sans-serif;
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
  }
`;
