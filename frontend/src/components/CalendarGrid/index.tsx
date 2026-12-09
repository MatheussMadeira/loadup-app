"use client";

import { Check } from "lucide-react";
import styled from "styled-components";

import { type DayMark, dayMarkLabel } from "@/lib/calendarMarks";

interface CalendarGridProps {
  year: number;
  month: number;
  marks: DayMark[];
  onMonthChange: (year: number, month: number) => void;
  /** Chamado com a data (YYYY-MM-DD) de um dia feito ou perdido. */
  onDaySelect?: (date: string) => void;
}

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

/**
 * Calendário do histórico: feito em brand com check, perdido em vermelho,
 * boxe com anel próprio, futuro sem marca. Legenda embaixo.
 */
export default function CalendarGrid({ year, month, marks, onMonthChange, onDaySelect }: CalendarGridProps) {
  const firstDay = new Date(year, month - 1, 1).getDay();

  const handlePrev = () => {
    if (month === 1) onMonthChange(year - 1, 12);
    else onMonthChange(year, month - 1);
  };

  const now = new Date();
  const atCurrentMonth = year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
  const handleNext = () => {
    if (atCurrentMonth) return;
    if (month === 12) onMonthChange(year + 1, 1);
    else onMonthChange(year, month + 1);
  };

  return (
    <StyledWrapper>
      <StyledHeader>
        <StyledNavButton type="button" onClick={handlePrev} aria-label="Mês anterior">
          ‹
        </StyledNavButton>
        <StyledTitle>
          {MONTH_NAMES[month - 1]} {year}
        </StyledTitle>
        <StyledNavButton type="button" onClick={handleNext} aria-label="Próximo mês" disabled={atCurrentMonth}>
          ›
        </StyledNavButton>
      </StyledHeader>
      <StyledGrid>
        {WEEKDAYS.map((d) => (
          <StyledWeekday key={d}>{d}</StyledWeekday>
        ))}
        {Array.from({ length: firstDay }).map((_, i) => (
          <div key={`empty-${i}`} />
        ))}
        {marks.map((mark) => {
          const clickable = Boolean(onDaySelect) && (mark.done || mark.missed);
          return (
            <StyledDayCell
              key={mark.day}
              as={clickable ? "button" : "div"}
              type={clickable ? "button" : undefined}
              $isToday={mark.today}
              $future={mark.future}
              $clickable={clickable}
              onClick={clickable ? () => onDaySelect?.(mark.day) : undefined}
              aria-label={dayMarkLabel(mark)}
            >
              <StyledDayNumber $isToday={mark.today}>{Number(mark.day.slice(8))}</StyledDayNumber>
              <StyledMarks aria-hidden="true">
                {mark.done && (
                  <StyledDone>
                    <Check size={10} strokeWidth={3.5} />
                  </StyledDone>
                )}
                {mark.missed && <StyledMissed />}
                {mark.boxing && <StyledBoxing />}
              </StyledMarks>
            </StyledDayCell>
          );
        })}
      </StyledGrid>
      <StyledLegend>
        <li>
          <StyledDone aria-hidden="true">
            <Check size={10} strokeWidth={3.5} />
          </StyledDone>
          Feito
        </li>
        <li>
          <StyledMissed aria-hidden="true" />
          Perdido
        </li>
        <li>
          <StyledBoxing aria-hidden="true" />
          Boxe
        </li>
      </StyledLegend>
    </StyledWrapper>
  );
}

const StyledWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const StyledHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const StyledTitle = styled.h3`
  margin: 0;
  font-family: var(--lu-font-display);
  font-size: 1.375rem;
  font-weight: 800;
  color: var(--lu-text);
`;

const StyledNavButton = styled.button`
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 999px;
  border: 1px solid var(--lu-line);
  background: transparent;
  color: var(--lu-text);
  font-size: 1.25rem;
  cursor: pointer;

  &:disabled {
    opacity: 0.3;
    cursor: default;
  }
`;

const StyledGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
`;

const StyledWeekday = styled.span`
  font-size: 0.6875rem;
  font-weight: 600;
  color: var(--lu-text-2);
  text-align: center;
  padding: 4px 0;
  text-transform: uppercase;
  letter-spacing: 0.08em;
`;

const StyledDayCell = styled.div<{ $isToday: boolean; $future: boolean; $clickable: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 48px;
  width: 100%;
  padding: 0;
  border-radius: 10px;
  background: transparent;
  border: 1px solid ${({ $isToday }) => ($isToday ? "var(--lu-brand)" : "transparent")};
  font-family: inherit;
  opacity: ${({ $future }) => ($future ? 0.45 : 1)};
  cursor: ${({ $clickable }) => ($clickable ? "pointer" : "default")};
  -webkit-tap-highlight-color: transparent;

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 1px;
  }
`;

const StyledDayNumber = styled.span<{ $isToday: boolean }>`
  font-size: 0.875rem;
  font-weight: ${({ $isToday }) => ($isToday ? 700 : 500)};
  color: ${({ $isToday }) => ($isToday ? "var(--lu-brand-text)" : "var(--lu-text)")};
`;

const StyledMarks = styled.span`
  display: flex;
  align-items: center;
  gap: 3px;
  min-height: 14px;
`;

const StyledDone = styled.span`
  display: inline-grid;
  place-items: center;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--lu-brand);
  color: var(--lu-on-brand);
`;

const StyledMissed = styled.span`
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--lu-danger);
`;

const StyledBoxing = styled.span`
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 3px;
  border: 2px solid var(--lu-text-2);
  transform: rotate(45deg);
`;

const StyledLegend = styled.ul`
  display: flex;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.75rem;
  color: var(--lu-text-2);

  li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
`;
