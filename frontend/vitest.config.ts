import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Testes unitários do front (fila offline, timer, helpers de data).
 * Lógica pura, sem navegador: ambiente node. TZ=UTC como no backend, para os
 * bugs de fuso aparecerem aqui e não só em produção.
 */
export default defineConfig({
  // Componentes .tsx renderizados nos testes (renderToStaticMarkup): JSX novo.
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
    env: { TZ: "UTC" },
  },
});
