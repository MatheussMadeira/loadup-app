import { describe, expect, it } from "vitest";

import { calendarMarks, dayMarkLabel, monthDays } from "./calendarMarks";

describe("Calendário do histórico", () => {
  it("dias do mês", () => {
    expect(monthDays(2026, 2)).toHaveLength(28);
    expect(monthDays(2026, 12)[0]).toBe("2026-12-01");
    expect(monthDays(2026, 12).at(-1)).toBe("2026-12-31");
  });

  it("feito, perdido, boxe e futuro são marcas diferentes", () => {
    const marks = calendarMarks({
      year: 2026,
      month: 12,
      today: "2026-12-08",
      sessions: [
        { day: "2026-12-01", status: "completed" },
        { day: "2026-12-03", status: "partial" },
      ],
      activities: [
        { day: "2026-12-02", type: "boxing" },
        { day: "2026-12-01", type: "boxing" },
      ],
      plannedTraining: new Set(["2026-12-01", "2026-12-03", "2026-12-04", "2026-12-02", "2026-12-10"]),
    });
    const by = (d: string) => marks.find((m) => m.day === d)!;
    expect(by("2026-12-01")).toMatchObject({ done: true, boxing: true, missed: false });
    expect(by("2026-12-02")).toMatchObject({ done: false, boxing: true, missed: false });
    expect(by("2026-12-03")).toMatchObject({ done: false, missed: true }); // começou e não concluiu
    expect(by("2026-12-04")).toMatchObject({ missed: true });
    expect(by("2026-12-05")).toMatchObject({ done: false, missed: false, boxing: false }); // descanso
    expect(by("2026-12-08")).toMatchObject({ today: true, missed: false });
    expect(by("2026-12-10")).toMatchObject({ future: true, missed: false });
    expect(dayMarkLabel(by("2026-12-01"))).toBe("1: treino feito, boxe");
  });

  it("modo programa (sem dia fixo): nada vira perdido", () => {
    const marks = calendarMarks({ year: 2026, month: 12, today: "2026-12-08", sessions: [], plannedTraining: null });
    expect(marks.some((m) => m.missed)).toBe(false);
  });
});
