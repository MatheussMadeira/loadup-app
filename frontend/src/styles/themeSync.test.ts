import { describe, expect, it } from "vitest";

import { reconcileTheme } from "./themeSync";

describe("reconcileTheme", () => {
  it("o perfil vence quando não há escolha local pendente", () => {
    expect(reconcileTheme("dark", false, "light")).toEqual({ kind: "adopt", preference: "light" });
  });
  it("escolha feita sem rede sobe para o perfil", () => {
    expect(reconcileTheme("system", true, "dark")).toEqual({ kind: "push", preference: "system" });
  });
  it("nada a fazer quando os dois concordam ou o perfil não respondeu", () => {
    expect(reconcileTheme("light", false, "light")).toEqual({ kind: "none" });
    expect(reconcileTheme("light", true, "light")).toEqual({ kind: "none" });
    expect(reconcileTheme("light", false, undefined)).toEqual({ kind: "none" });
  });
});
