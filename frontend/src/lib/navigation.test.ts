import { describe, expect, it } from "vitest";

import { activeTab, isWorkoutMode, NAV_TABS } from "./navigation";

describe("navegação", () => {
  it("4 abas na ordem do SPEC", () => {
    expect(NAV_TABS.map((t) => t.label)).toEqual(["Início", "Fila", "Progresso", "Perfil"]);
  });
  it("modo treino esconde a barra", () => {
    expect(isWorkoutMode("/train")).toBe(true);
    expect(isWorkoutMode("/session/completed")).toBe(true);
    expect(isWorkoutMode("/session/2026-12-01")).toBe(false);
    expect(isWorkoutMode("/home")).toBe(false);
  });
  it("aba ativa inclui as telas filhas", () => {
    expect(activeTab("/home")).toBe("/home");
    expect(activeTab("/training-plan/monday")).toBe("/home");
    expect(activeTab("/program/workouts/abc")).toBe("/queue");
    expect(activeTab("/history")).toBe("/progress");
    expect(activeTab("/friends")).toBe("/profile");
    expect(activeTab("/login")).toBeNull();
  });
});
