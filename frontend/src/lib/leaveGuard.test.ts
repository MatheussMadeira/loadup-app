import { describe, expect, it } from "vitest";

import { leavingHref } from "./leaveGuard";

const loc = { origin: "https://app.example", pathname: "/program", search: "" };
const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
const a = (href: string, extra: Partial<{ target: string; download: boolean }> = {}) => ({
  href: new URL(href, loc.origin).href,
  target: extra.target ?? "",
  hasAttribute: (name: string) => name === "download" && !!extra.download,
});

describe("aviso ao sair com alterações", () => {
  it("segura links internos para outra tela", () => {
    expect(leavingHref(a("/home"), click, loc)).toBe("/home");
    expect(leavingHref(a("/program/workouts/1?x=1#y"), click, loc)).toBe("/program/workouts/1?x=1#y");
  });

  it("deixa passar o que não sai da tela ou não é navegação do app", () => {
    expect(leavingHref(null, click, loc)).toBeNull();
    expect(leavingHref(a("/program"), click, loc)).toBeNull();
    expect(leavingHref(a("https://outro.site/x"), click, loc)).toBeNull();
    expect(leavingHref(a("/home", { target: "_blank" }), click, loc)).toBeNull();
    expect(leavingHref(a("/arquivo.csv", { download: true }), click, loc)).toBeNull();
    expect(leavingHref(a("/home"), { ...click, metaKey: true }, loc)).toBeNull();
    expect(leavingHref(a("/home"), { ...click, button: 1 }, loc)).toBeNull();
    expect(leavingHref(a("/home"), { ...click, defaultPrevented: true }, loc)).toBeNull();
  });
});
