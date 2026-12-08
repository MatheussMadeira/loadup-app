import { describe, expect, it } from "vitest";

import { formatMMSS } from "@/lib/formatMMSS";

// Teste de fumaça da infra do Vitest: alias @/ e TZ=UTC.
describe("infra de testes do front", () => {
  it("roda em UTC", () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(0);
  });

  it("formata segundos como mm:ss", () => {
    expect(formatMMSS(90)).toBe("01:30");
    expect(formatMMSS(5)).toBe("00:05");
  });
});
