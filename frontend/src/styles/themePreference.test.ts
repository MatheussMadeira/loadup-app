import { describe, expect, it } from "vitest";

import { readThemePreference, resolveTheme, THEME_BOOT_SCRIPT } from "./themePreference";

const store = (values: Record<string, string>) => ({ getItem: (k: string) => values[k] ?? null });

describe("tema", () => {
  it("lê a escolha, com a chave antiga como reserva e escuro como padrão", () => {
    expect(readThemePreference(store({}))).toBe("dark");
    expect(readThemePreference(store({ loadup_theme: "system" }))).toBe("system");
    expect(readThemePreference(store({ loadup_theme_mode: "light" }))).toBe("light");
    expect(readThemePreference(store({ loadup_theme: "roxo" }))).toBe("dark");
    expect(readThemePreference({ getItem: () => { throw new Error("privado"); } })).toBe("dark");
  });

  it("resolve o Sistema pelo aparelho", () => {
    expect(resolveTheme("system", true)).toBe("light");
    expect(resolveTheme("system", false)).toBe("dark");
    expect(resolveTheme("light", false)).toBe("light");
  });

  it("o script do <head> aplica o mesmo tema", () => {
    const attrs: Record<string, string> = {};
    const run = (values: Record<string, string>, light: boolean) => {
      new Function("localStorage", "matchMedia", "document", THEME_BOOT_SCRIPT)(
        store(values),
        () => ({ matches: light }),
        { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } },
      );
      return attrs["data-theme"];
    };
    expect(run({}, true)).toBe("dark");
    expect(run({ loadup_theme: "system" }, true)).toBe("light");
    expect(run({ loadup_theme_mode: "light" }, false)).toBe("light");
  });
});
