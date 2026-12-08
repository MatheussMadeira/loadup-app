import { saoPauloWeekStart, weekStreak } from '../src/progression/week-streak';

/** M5: sequência em semanas seguidas com treino (segunda a domingo, São Paulo). */
describe('weekStreak', () => {
  // Datas em São Paulo (UTC-3): dia D às 10h locais.
  const sp = (day: string, time = '10:00') => new Date(`${day}T${time}:00-03:00`);
  const NOW = sp('2026-12-09'); // quarta-feira

  it('semana de segunda a domingo no fuso de São Paulo', () => {
    // Domingo 23:30 em SP já é segunda em UTC, mas ainda é a semana anterior.
    expect(saoPauloWeekStart(sp('2026-12-06', '23:30'))).toBe(saoPauloWeekStart(sp('2026-11-30')));
    expect(saoPauloWeekStart(sp('2026-12-07', '00:10'))).toBe(Date.UTC(2026, 11, 7));
  });

  it('sem treino: zero', () => {
    expect(weekStreak([], NOW)).toEqual({ currentWeeks: 0, longestWeeks: 0 });
  });

  it('três semanas seguidas, com qualquer número de treinos por semana', () => {
    const dates = [sp('2026-11-24'), sp('2026-11-26'), sp('2026-12-01'), sp('2026-12-08'), sp('2026-12-09')];
    expect(weekStreak(dates, NOW)).toEqual({ currentWeeks: 3, longestWeeks: 3 });
  });

  it('semana atual ainda sem treino não quebra: conta a partir da semana passada', () => {
    const dates = [sp('2026-11-24'), sp('2026-12-01')];
    expect(weekStreak(dates, NOW)).toEqual({ currentWeeks: 2, longestWeeks: 2 });
  });

  it('uma semana inteira sem treino zera a atual e mantém a maior', () => {
    const dates = [sp('2026-11-03'), sp('2026-11-10'), sp('2026-11-17'), sp('2026-11-24')];
    expect(weekStreak(dates, NOW)).toEqual({ currentWeeks: 0, longestWeeks: 4 });
  });

  it('dias de descanso e de boxe no meio da semana não importam', () => {
    const dates = [sp('2026-11-30'), sp('2026-12-06', '20:00'), sp('2026-12-07')];
    expect(weekStreak(dates, NOW).currentWeeks).toBe(2);
  });
});
