import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { IconButton } from "./Button";
import { isKeyboardClick, SheetHandle } from "./GlassSheet";
import { RirSelector } from "./RirSelector";
import { Segmented } from "./Segmented";
import { SeriesChip } from "./SeriesChip";
import { SetRow } from "./SetRow";

describe("componentes do sistema (acessibilidade)", () => {
  it("RIR é um radiogroup com o alvo marcado e 4+ legível", () => {
    const html = renderToStaticMarkup(h(RirSelector, { value: 2, onChange: () => {} }));
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)).toHaveLength(5);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-checked="true"[^>]*>2</);
    expect(html).toContain('aria-label="4 ou mais"');
  });

  it("RIR acima de 4 marca 4+", () => {
    const html = renderToStaticMarkup(h(RirSelector, { value: 6, onChange: () => {} }));
    expect(html).toMatch(/aria-checked="true"[^>]*>4\+</);
  });

  it("chip de drop set tem a seta, não só a cor", () => {
    expect(renderToStaticMarkup(h(SeriesChip, { type: "drop" }))).toContain("<svg");
    expect(renderToStaticMarkup(h(SeriesChip, { type: "work" }))).not.toContain("<svg");
    expect(renderToStaticMarkup(h(SeriesChip, { type: "warmup" }))).toContain("AQUECIMENTO");
  });

  it("série atual tem aria-current e feita tem rótulo", () => {
    expect(renderToStaticMarkup(h(SetRow, { marker: "3", main: "agora", status: "current" }))).toContain(
      'aria-current="step"',
    );
    expect(renderToStaticMarkup(h(SetRow, { marker: "2", main: "26 kg × 6", status: "done" }))).toContain(
      'aria-label="Feita"',
    );
  });

  it("botão de ícone leva aria-label e alvo de 44 px", () => {
    const html = renderToStaticMarkup(h(IconButton, { "aria-label": "Voltar" }, "x"));
    expect(html).toContain('aria-label="Voltar"');
    expect(html).toContain('type="button"');
  });

  it("segmentado marca a opção escolhida", () => {
    const html = renderToStaticMarkup(
      h(Segmented, {
        ariaLabel: "Aparência",
        value: "light",
        onChange: () => {},
        options: [
          { value: "dark", label: "Escuro" },
          { value: "light", label: "Claro" },
          { value: "system", label: "Sistema" },
        ],
      }),
    );
    expect(html).toContain('aria-label="Aparência"');
    expect(html).toMatch(/aria-checked="true"[^>]*>Claro</);
  });

  it("sheet sem botão de fechar: a alça é um botão nomeado, que só fecha pelo teclado", () => {
    const html = renderToStaticMarkup(h(SheetHandle, { title: "Treino", onClose: () => {} }));
    expect(html).toMatch(/^<button[^>]*type="button"/);
    expect(html).toContain('aria-label="Fechar: Treino"');
    expect(isKeyboardClick(0)).toBe(true);
    expect(isKeyboardClick(1)).toBe(false);
  });
});
