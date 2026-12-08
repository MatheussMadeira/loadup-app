import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { dayKeyOf, dayNumberOf, formatShortDate, todayIso } from "./formatDate";
import { isToday } from "@/app/(app)/home/utils";

/** I17: "hoje" e o número do dia não podem sair do UTC nem do fuso do aparelho. */
describe.each(["America/Sao_Paulo", "America/Manaus", "UTC", "Asia/Tokyo"])(
  "datas com o aparelho em %s",
  (tz) => {
    const original = process.env.TZ;
    beforeAll(() => {
      process.env.TZ = tz;
    });
    afterAll(() => {
      process.env.TZ = original;
      vi.useRealTimers();
    });

    it("dia da API é o prefixo (dia de SP), venha com -03:00 ou com Z", () => {
      expect(dayKeyOf("2026-12-01T00:00:00-03:00")).toBe("2026-12-01");
      expect(dayKeyOf("2026-12-01T00:00:00Z")).toBe("2026-12-01");
      expect(dayKeyOf("2026-12-01")).toBe("2026-12-01");
      expect(dayNumberOf("2026-12-01T00:00:00-03:00")).toBe(1);
      expect(dayNumberOf("2026-11-30T00:00:00-03:00")).toBe(30);
    });

    it("data curta mostra o dia de SP", () => {
      expect(formatShortDate("2026-12-01T00:00:00-03:00")).toMatch(/^01/);
    });
  },
);

describe("todayIso / isToday", () => {
  const original = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "America/Sao_Paulo";
  });
  afterAll(() => {
    process.env.TZ = original;
    vi.useRealTimers();
  });

  it("às 22h de SP o dia ainda é hoje, mesmo com o UTC já no dia seguinte", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T01:00:00Z")); // 08/12 22:00 em SP
    expect(new Date().toISOString().slice(0, 10)).toBe("2026-12-09");
    expect(todayIso()).toBe("2026-12-08");
    expect(isToday("2026-12-08T00:00:00-03:00")).toBe(true);
    expect(isToday("2026-12-09T00:00:00-03:00")).toBe(false);
  });

  it("logo depois da meia-noite em SP já é o dia novo", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T03:05:00Z")); // 09/12 00:05 em SP
    expect(todayIso()).toBe("2026-12-09");
  });
});
