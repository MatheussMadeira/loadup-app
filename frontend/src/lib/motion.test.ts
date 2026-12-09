import { describe, expect, it } from "vitest";

import { countDuration, pageEnter, SHEET_SPRING, SHEET_WORKOUT, sheetTransition, tabIndex, WORKOUT_MAX_MS } from "./motion";

describe("Movimento", () => {
  it("troca de aba desliza no sentido da aba; outras telas só fade; treino sem animação", () => {
    expect(pageEnter("/home", "/queue")).toEqual({ x: 16, duration: 0.2 });
    expect(pageEnter("/profile", "/progress")).toEqual({ x: -16, duration: 0.2 });
    expect(pageEnter("/queue", "/program")).toEqual({ x: 0, duration: 0.2 });
    expect(pageEnter(null, "/home")).toEqual({ x: 0, duration: 0.2 });
    expect(pageEnter("/home", "/train")).toBeNull();
    expect(pageEnter("/train", "/session/completed")).toEqual({ x: 0, duration: 0.2 });
    expect(tabIndex("/friends")).toBe(3);
  });

  it("sheets: mola fora do treino, até 200 ms no treino", () => {
    expect(sheetTransition("/home")).toBe(SHEET_SPRING);
    expect(sheetTransition("/train")).toBe(SHEET_WORKOUT);
    expect((SHEET_WORKOUT as { duration: number }).duration * 1000).toBeLessThanOrEqual(WORKOUT_MAX_MS);
  });

  it("números contam rápido no treino e não animam sem mudança", () => {
    expect(countDuration("/train", 5) * 1000).toBeLessThanOrEqual(WORKOUT_MAX_MS);
    expect(countDuration("/progress", 5)).toBe(0.6);
    expect(countDuration("/progress", 0)).toBe(0);
  });
});
