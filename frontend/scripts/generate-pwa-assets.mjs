/**
 * Gera os assets de PWA (fase R):
 *
 *  - icons/*                 copiados de loadup-design-handoff/design/brand
 *                            (192, 512, maskable e o apple-touch de 180)
 *  - splash/*.png            telas de launch do iOS (apple-touch-startup-image),
 *                            o app-icon sobre o fundo #0A0A0B
 *
 * Rode com `npm run gen:pwa` sempre que a marca mudar.
 * A lista de resolucoes vive em src/lib/pwaSplashScreens.json — mesma fonte
 * que o layout usa pra montar as tags <link>, entao os dois nunca divergem.
 */
import { copyFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const BRAND = path.join(ROOT, "..", "loadup-design-handoff", "design", "brand");
const SOURCE_ICON = path.join(BRAND, "icon-512.png");

const APPLE_SPLASH_SCREENS = JSON.parse(
  await readFile(path.join(ROOT, "src", "lib", "pwaSplashScreens.json"), "utf8"),
);

/** Fundo do app no tema escuro (--lu-bg). */
const SPLASH_BG = "#0A0A0B";

function roundedMask(size, radiusRatio) {
  const r = Math.round(size * radiusRatio);
  return Buffer.from(
    `<svg width="${size}" height="${size}">` +
      `<rect width="${size}" height="${size}" rx="${r}" ry="${r}" fill="#fff"/>` +
      `</svg>`,
  );
}

async function copyBrandIcons() {
  const pairs = [
    ["icon-192.png", "icon-192.png"],
    ["icon-512.png", "icon-512.png"],
    ["icon-maskable-512.png", "icon-maskable-512.png"],
    ["apple-touch-icon.png", "icon-180.png"],
    ["favicon.svg", "favicon.svg"],
  ];
  for (const [from, to] of pairs) {
    await copyFile(path.join(BRAND, from), path.join(PUBLIC, "icons", to));
  }
  return pairs.map(([, to]) => `icons/${to}`);
}

async function generateSplashScreens() {
  const dir = path.join(PUBLIC, "splash");
  await mkdir(dir, { recursive: true });

  const written = [];

  for (const screen of APPLE_SPLASH_SCREENS) {
    const { width, height, file } = screen;

    // Ícone arredondado flutuando sobre o fundo do app, como um app nativo.
    const logoSize = Math.round(Math.min(width, height) * 0.28);
    const logo = await sharp(SOURCE_ICON)
      .resize(logoSize, logoSize)
      .composite([
        { input: roundedMask(logoSize, 0.2237), blend: "dest-in" },
      ])
      .png()
      .toBuffer();

    await sharp({
      create: {
        width,
        height,
        channels: 4,
        background: SPLASH_BG,
      },
    })
      .composite([
        {
          input: logo,
          top: Math.round((height - logoSize) / 2),
          left: Math.round((width - logoSize) / 2),
        },
      ])
      .png()
      .toFile(path.join(dir, file));

    written.push(`splash/${file}`);
  }

  return written;
}

const results = [...(await copyBrandIcons()), ...(await generateSplashScreens())];

console.log(`Gerados ${results.length} arquivos:`);
for (const r of results) console.log("  public/" + r);
