/**
 * Capturas de tela 390×844 com API falsa: nenhuma requisição sai da máquina.
 *
 * Uso (na pasta frontend, depois de `npx next build`):
 *   npx next start -p 3999
 *   node scripts/screenshots.cjs <pastaDeSaida> "rota:tema,rota:tema"
 *
 * Garantias:
 * - recusa rodar se o build tiver a URL de uma API que não seja local (ver
 *   apiUrl.config.js: fora da Vercel o build já usa a API local);
 * - toda requisição que não seja do próprio front (localhost:3999) recebe
 *   resposta das fixtures abaixo; nada é repassado para a rede.
 */
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules/puppeteer-core"));

const OUT = process.argv[2];
const BASE = "http://localhost:3999";
const API = "http://localhost:3000";

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "HS256" })}.${b64({ sub: "u1", exp: 4102444800 })}.sig`;

const today = new Date();
const iso = today.toISOString().slice(0, 10);

const session = {
  _id: "s-today",
  userId: "u1",
  date: iso,
  dayOfWeek: "tuesday",
  status: "completed",
  workoutId: "w-b",
  workoutName: "B",
  activeSeconds: 3120,
  program: { cycle: 1, week: 2, rirMin: 2, rirMax: 2, volumeMultiplier: 1, deload: false },
  createdAt: iso,
  updatedAt: iso,
  records: [
    { _id: "r1", exerciseName: "Supino inclinado c/ halteres", seriesType: "warmup", seriesOrder: 1, weight: 14, repsCompleted: 10, restTime: 60 },
    ...[2, 3, 4, 5].map((n) => ({ _id: `r${n}`, exerciseName: "Supino inclinado c/ halteres", seriesType: "work", seriesOrder: n, weight: n === 2 ? 28 : 26, repsCompleted: 6, rirActual: 2, restTime: 120 })),
    ...[1, 2, 3, 4].map((n) => ({ _id: `p${n}`, exerciseName: "Remada curvada", seriesType: "work", seriesOrder: n, weight: 50, repsCompleted: 8, rirActual: n === 4 ? 1 : 2, restTime: 120 })),
  ],
};

const point = (sessionId, weight, reps) => ({
  sessionId, date: iso, day: iso, workoutName: "B", deload: false, cycle: 1, week: 1, cycleLabel: null,
  sets: 4, workSets: 4, bestSet: { weight, reps }, e1rm: null, volume: 0,
});

function fixture(url) {
  const u = new URL(url);
  const p = u.pathname.replace(/^\/backend-api/, "");
  if (p === "/training-sessions/today") return session;
  if (p === "/workouts")
    return [{ _id: "w-b", name: "B", exercises: [
      { _id: "e1", name: "Supino inclinado c/ halteres", exerciseId: "x1", muscleGroup: "Peito", series: [] },
      { _id: "e2", name: "Remada curvada", exerciseId: "x2", muscleGroup: "Costas", series: [] },
    ] }];
  if (p === "/progress/x1") return { exercise: { _id: "x1", name: "Supino" }, totalSessions: 2, personalRecord: null, bestE1rm: null, sessions: [point("old", 26, 8), point("s-today", 28, 6)] };
  if (p === "/progress/x2") return { exercise: { _id: "x2", name: "Remada" }, totalSessions: 2, personalRecord: null, bestE1rm: null, sessions: [point("old", 50, 8), point("s-today", 50, 8)] };
  if (p === "/program/next") return { warnings: [{ code: "boxing_today", message: "" }], options: [], todaySession: session };
  if (p === "/users/me") return { _id: "u1", name: "Atleta", email: "x", themePreference: globalThis.__theme };
  if (p.startsWith("/notifications/unread-count")) return { count: 0 };
  if (p.startsWith("/notifications")) return [];
  if (p === "/training-sheet")
    return { _id: "ts", days: [
      { dayOfWeek: "monday", status: "training", exercises: [
        { _id: "a1", name: "Agachamento livre", muscleGroup: "Perna", series: [{ type: "warmup", reps: 10, restTime: 60 }, { type: "work", reps: 6, restTime: 150 }, { type: "work", reps: 6, restTime: 150 }] },
        { _id: "a2", name: "Supino reto", muscleGroup: "Peito", series: [{ type: "work", reps: 8, restTime: 120 }, { type: "work", reps: 8, restTime: 120 }] },
      ] },
      { dayOfWeek: "tuesday", status: "rest", exercises: [] },
      { dayOfWeek: "wednesday", status: "training", exercises: [{ _id: "a3", name: "Remada curvada", muscleGroup: "Costas", series: [{ type: "work", reps: 8, restTime: 120 }] }] },
    ] };
  if (p === "/program") return null;
  if (/^\/training-sheet\/days\/[a-z]+\/exercises$/.test(p)) return p.includes("monday") ? [{ _id: "a1", name: "Agachamento livre", muscleGroup: "Perna", series: [{ type: "warmup", reps: 10, restTime: 60 }, { type: "work", reps: 6, restTime: 150 }] }, { _id: "a2", name: "Supino reto", muscleGroup: "Peito", series: [{ type: "work", reps: 8, restTime: 120 }] }] : [];
  if (p === "/friendships") return [];
  if (p.startsWith("/history")) return { range: {}, totals: { sessions: 12, sets: 200, volume: 0 }, sessions: [] };
  if (p.startsWith("/program/week")) return { goal: 3, done: 1, days: [] };
  return {};
}

async function shoot(browser, route, theme, name, { reduced = false } = {}) {
  globalThis.__theme = theme;
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  if (reduced) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on("response", (r) => { if (r.status() === 401) console.log("401", r.url()); });
  page.on("request", (req) => {
    const url = req.url();
    const isApi = url.startsWith(`${BASE}/backend-api/`) || (!url.startsWith(BASE) && !url.startsWith("data:"));
    if (isApi) {
      if (req.method() === "OPTIONS") return req.respond({ status: 204, headers: cors() });
      return req.respond({ status: 200, contentType: "application/json", headers: cors(), body: JSON.stringify(fixture(req.url())) });
    }
    // Só o próprio front segue; o resto já foi respondido acima.
    if (url.startsWith(BASE) || url.startsWith("data:")) return req.continue();
    return req.abort();
  });
  page.on("pageerror", (e) => console.log(`[${name}] pageerror:`, e.message));
  page.on("console", (m) => { if (m.type() === "error") console.log(`[${name}] console:`, m.text().slice(0, 400)); });
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.evaluate(
    (t, token) => {
      localStorage.setItem("loadup_theme", t);
      if (token) {
        localStorage.setItem("loadup_token", token);
        localStorage.setItem("loadup_token_expires_at", String(Date.now() + 3600e3));
      } else {
        localStorage.removeItem("loadup_token");
      }
    },
    theme,
    route === "/login" ? null : TOKEN,
  );
  await page.goto(`${BASE}${route}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 1500));
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  await page.close();
}

function cors() {
  return {
    "Access-Control-Allow-Origin": BASE,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "authorization, content-type, x-client-version",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  };
}

/** Para antes de abrir o navegador se o bundle apontar para fora da máquina. */
function assertLocalBuild() {
  const dir = path.join(ROOT, ".next/static");
  if (!fs.existsSync(dir)) throw new Error("Sem build: rode `npx next build` antes.");
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const file = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(file);
      else if (file.endsWith(".js") && /onrender\.com|https:\/\/[^"'\s]*loadup[^"'\s]*api/i.test(fs.readFileSync(file, "utf8"))) {
        throw new Error(`O build aponta para uma API remota (${path.relative(ROOT, file)}). Refaça o build sem VERCEL=1.`);
      }
    }
  }
}

(async () => {
  assertLocalBuild();
  const browser = await puppeteer.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
    args: ["--no-first-run"],
  });
  const list = (process.argv[3] || "login:dark,login:light,session/completed:dark,session/completed:light").split(",");
  for (const item of list) {
    const [route, theme] = item.split(":");
    await shoot(browser, `/${route}`, theme, `${route.replace(/\//g, "_")}-${theme}`);
  }
  await browser.close();
})();
