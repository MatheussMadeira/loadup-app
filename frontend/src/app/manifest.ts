import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    // `id` fixo evita que o navegador trate o app como uma instalacao nova
    // quando o start_url mudar no futuro.
    id: "/",
    name: "Loadup",
    short_name: "Loadup",
    description: "Treino de força para quem luta boxe",
    start_url: "/home",
    // Sem `scope` o navegador infere a partir do start_url (/home), e qualquer
    // navegacao pra fora dele abriria no Safari em vez de ficar no app.
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // Fundo do app no tema escuro (--lu-bg), igual ao splash: sem flash de
    // cor errada no launch.
    background_color: "#0A0A0B",
    theme_color: "#0A0A0B",
    categories: ["health", "fitness", "lifestyle"],
    lang: "pt-BR",
    dir: "ltr",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        // Com safe zone: o Android recorta o icone em circulo/squircle e sem
        // esta variante o logo sai cortado.
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
