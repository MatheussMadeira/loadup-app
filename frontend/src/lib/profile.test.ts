import { describe, expect, it } from "vitest";

import { initialsOf, profileSubtitle } from "./profile";

describe("perfil", () => {
  it("iniciais do primeiro e do último nome", () => {
    expect(initialsOf("Matheus Magalhaes Madeira")).toBe("MM");
    expect(initialsOf("ana")).toBe("A");
    expect(initialsOf("  ")).toBe("?");
  });
  it("subtítulo", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    expect(profileSubtitle(35, "2026-06-10T12:00:00Z", now)).toBe("35 sessões · desde junho");
    expect(profileSubtitle(1, "2025-03-10T12:00:00Z", now)).toBe("1 sessão · desde março de 2025");
    expect(profileSubtitle(undefined, undefined, now)).toBe("");
  });
});
