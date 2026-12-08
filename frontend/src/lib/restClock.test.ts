import { describe, expect, it } from "vitest";

import { endsAtLabel, formatClock, restAriaLabel } from "./restClock";

describe("relógio do descanso", () => {
  it("formata", () => {
    expect(formatClock(134)).toBe("2:14");
    expect(formatClock(5)).toBe("0:05");
    expect(formatClock(-3)).toBe("0:00");
  });
  it("termina às (TZ=UTC nos testes)", () => {
    expect(endsAtLabel(Date.UTC(2026, 0, 1, 15, 42, 10))).toBe("termina às 15:42");
  });
  it("rótulo acessível", () => {
    expect(restAriaLabel(134, 180)).toBe("Faltam 2 minutos e 14 segundos de 3 minutos");
    expect(restAriaLabel(61, 75)).toBe("Faltam 1 minuto e 1 segundo de 1 minuto e 15 segundos");
  });
});
