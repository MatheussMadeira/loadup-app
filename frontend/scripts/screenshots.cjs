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

// Cenário "coach": programa ativo, treino A em andamento e uma conversa com
// leitura do histórico, aviso de dor e cartão de troca pendente.
const coachWorkout = {
  workoutId: "w-a", name: "A", optional: false, isNext: true, lastDoneAt: null, warnings: [],
  exercises: [
    { _id: "c1", name: "Agachamento livre", muscleGroup: "Pernas", exerciseId: "x3", series: [{ type: "work", repsMin: 4, repsMax: 6, restTime: 150, suggestedWeight: 80 }] },
    { _id: "c2", name: "Afundo búlgaro", muscleGroup: "Pernas", exerciseId: "x4", perSide: true, series: [1, 2, 3].map((order) => ({ type: "work", order, repsMin: 8, repsMax: 8, restTime: 90, suggestedWeight: 16 })) },
  ],
};
const coachSession = { ...session, status: "active", workoutId: "w-a", workoutName: "A", records: [
  { _id: "k1", exerciseName: "Agachamento livre", seriesType: "work", seriesOrder: 1, weight: 80, repsCompleted: 6, rirActual: 2, restTime: 150 },
] };
const coachMessages = [
  { _id: "m1", role: "user", content: "Posso trocar o búlgaro por leg press hoje?", tools: [], proposal: null },
  {
    _id: "m2", role: "assistant", tools: ["leu seu histórico de 14 dias"],
    content: "Pode. Faça **leg press 3×8**, pés altos e afastados, RIR 2. Mantém o estímulo de perna e pede menos equilíbrio.\n\nAtenção: se a troca é por dor no joelho, pare o exercício e procure um profissional.",
    proposal: { id: "m2", kind: "replace_exercise", workoutId: "w-a", exerciseId: "c2", newExercise: "Leg press", before: "Afundo búlgaro 3×8 por lado", after: "Leg press 3×8 por lado", status: "pending" },
  },
];

// ─── PunchUp (fase P) ───
// Conteúdo gerado do backend (src/punchup/content) no formato do GET /punchup/content.
const PU_CONTENT = require("./fixtures/punchup-content.json");
const puAchievements = PU_CONTENT.achievements.map((a, i) => ({
  ...a,
  unlockedAt: i < 4 ? iso : null,
  current: i < 4 ? 1 : i % 3,
  target: i < 4 ? 1 : 5,
}));
const puTrack = (level, label, state) => ({
  level, label, state,
  sessions: PU_CONTENT.sessions.filter((s) => s.level === level).map((s) => ({
    slug: s.slug, order: s.order, isTest: s.isTest, title: s.title, theme: s.theme,
    state: state === "current" ? (s.order < 5 ? "done" : s.order === 5 ? "next" : "locked") : "locked",
    timesDone: state === "current" && s.order < 5 ? 1 : 0, lastAt: null,
  })),
});
const puNext = PU_CONTENT.sessions.find((s) => s.slug === "beg-5");
const puProgress = () => ({
  level: "beginner", levelLabel: "Iniciante", levelStartedAt: iso, startedAt: iso,
  totalXp: 340, levelXp: 340, levelXpTarget: 700, testUnlocked: false,
  testMissing: ["completar as 6 sessões", "360 XP a mais no nível"], testsPassed: [], trackFree: false,
  next: { slug: puNext.slug, title: puNext.title, theme: puNext.theme, isTest: false, order: 5, coachNote: puNext.coachNote, estimates: puNext.estimates },
  levelSessionCount: 6, levelSessionsDone: 4,
  track: [puTrack("beginner", "Iniciante", "current"), puTrack("intermediate", "Intermediário", "locked"), puTrack("advanced", "Avançado", "locked")],
  achievements: puAchievements, lastAchievement: puAchievements[3],
  week: { boxingDays: 2, target: 3, days: [] },
  settings: { voice: true, voiceEverySec: 7, bellVolume: 0.8, stance: globalThis.__scenario === "pu-canhoto" ? "southpaw" : "orthodox", equipment: ["rope"], weeklyBoxingTarget: 3, onboardingDone: globalThis.__scenario !== "pu-novo", heavyLegWorkoutIds: [] },
});

function punchupFixture(p) {
  if (p === "/punchup/content") return PU_CONTENT;
  if (p === "/punchup/progress") return puProgress();
  if (p === "/punchup/precheck")
    return globalThis.__scenario === "pu-avisos"
      ? { slug: "beg-5", short: false, suggestShort: true, warnings: [
          { code: "boxing_days_over_4", message: "Hoje seria o 5º dia de boxe na semana (academia + PunchUp). Mais de 4 atrapalha a recuperação: o PunchUp substitui um boxe perdido, não entra a mais." },
          { code: "heavy_legs_tomorrow", message: "O próximo treino é o treino A, de perna pesada. Sessão longa na véspera cansa as pernas para o agachamento." },
        ] }
      : { slug: "beg-5", short: false, suggestShort: false, warnings: [] };
  if (p === "/punchup/history") return { sessions: [], boxingDays: [] };
  if (/^\/punchup\/sessions\/[^/]+\/complete$/.test(p)) {
    const progress = puProgress();
    return { xp: { base: 80, work: 40, bonus: 0, total: 120 }, testPassed: null, levelUp: null,
      newAchievements: [PU_CONTENT.achievements[1]], progress: { ...progress, levelXp: 460, totalXp: 460 }, boxingDay: true };
  }
  if (p.startsWith("/punchup/")) return {};
  return undefined;
}

/**
 * Treino em andamento guardado no aparelho (lib/punchup/run), para as
 * capturas do round: o relógio começa `at` segundos antes de agora, mais o
 * tempo de carregar a página.
 */
const LOAD_SEC = 3;
function puRun(scenario) {
  // Defesa e contra só aparece nos rounds de 3 min (intermediário em diante).
  const slug = { "pu-defesa": "int-1", "pu-avancado": "adv-2", "pu-tronco": "int-3", "pu-mao": "int-3", "pu-peso": "int-4", "pu-prova-pular": "beg-test" }[scenario] ?? "beg-5";
  const session = PU_CONTENT.sessions.find((s) => s.slug === slug);
  const templates = new Map(PU_CONTENT.templates.map((t) => [t.id, t]));
  const blockIndex = session.blocks.findIndex((b) => b.kind === "shadow");
  // Linha do tempo do shadow: preparar 5 s, rounds e descansos (igual a lib/punchup/engine).
  const marks = [];
  let t = 5;
  session.blocks[blockIndex].rounds.forEach((r, i, all) => {
    const tpl = templates.get(r.templateId);
    const start = t;
    const len = tpl.segments.reduce((a, x) => a + x.durationSec, 0);
    tpl.segments.forEach((seg) => {
      marks.push({ type: seg.type, start: t, end: t + seg.durationSec, roundEnd: start + len, templateId: r.templateId });
      t += seg.durationSec;
    });
    if (i < all.length - 1) {
      marks.push({ type: "restBetween", start: t, end: t + tpl.restBetweenRoundsSec });
      t += tpl.restBetweenRoundsSec;
    }
  });
  const combo = marks.find((m) => m.type === "combo");
  const rest = marks.find((m) => m.type === "restBetween");
  const footwork = marks.find((m) => m.type === "footwork");
  const defense = marks.find((m) => m.type === "defense");
  const at = {
    "pu-preparar": 0.5,
    "pu-trabalho": combo.start + 12,
    "pu-avancado": combo.start + 6,
    "pu-footwork": footwork ? footwork.start + 4 : undefined,
    "pu-defesa": defense ? defense.start + 6 : undefined,
    "pu-tronco": (marks.find((m) => m.type === "instruction") ?? combo).start + 8,
    "pu-mao": (marks.find((m) => m.type === "lead") ?? combo).start + 8,
    "pu-peso": (marks.find((m) => m.templateId && m.templateId.startsWith("r3-weighted")) ?? combo).start + 21,
    "pu-ultimos10": combo.roundEnd - 7.5,
    "pu-descanso": rest.start + 10,
    "pu-pular-toast": rest.start + 10,
    "pu-prova-pular": rest.start + 10,
    "pu-pausado": combo.start + 12,
    "pu-dor": combo.start + 12,
    "pu-som": combo.start + 12,
    "pu-offline": combo.start + 12,
  }[scenario];
  const now = Date.now();
  const base = {
    v: 1, userId: "u1", clientId: "shot-run-1", slug, level: session.level, isTest: !!session.isTest, title: session.title,
    short: false, equipment: scenario === "pu-peso" ? ["rope", "dumbbell"] : ["rope"], date: iso, startedAt: now - 20 * 60e3, blockIndex, stage: "block",
    clock: null, transitionEndsAt: null, lap: 1, checked: [], lapRestEndsAt: null,
    workSecDone: 0, shadowRoundsDone: 0, pain: null, endedEarly: false, completedAt: null,
  };
  if (at !== undefined) {
    const startedAt = now - (at - LOAD_SEC) * 1000;
    const paused = scenario === "pu-pausado" || scenario === "pu-dor";
    return { ...base, clock: { startedAt, pausedAt: paused ? now + LOAD_SEC * 1000 : null, pausedMs: 0 } };
  }
  if (scenario === "pu-troca") return { ...base, stage: "transition", blockIndex: blockIndex - 1, transitionEndsAt: now + 40e3 };
  if (scenario === "pu-circuito") {
    return { ...base, blockIndex: session.blocks.findIndex((b) => b.kind === "circuit"), lap: 2, checked: [0, 1] };
  }
  if (scenario === "pu-pulado-fim") {
    const rope = session.blocks.findIndex((b) => b.kind === "rope");
    return {
      ...base, stage: "finish", completedAt: now, workSecDone: 1080, shadowRoundsDone: 3,
      roundsDone: session.blocks.filter((b) => b.kind === "rope" || b.kind === "shadow").reduce((n, b) => n + b.rounds.length, 0) - 2, blockIndex: session.blocks.length - 1,
      skippedRounds: [
        { blockIndex: rope, kind: "rope", round: 2 },
        { blockIndex, kind: "shadow", round: 3, title: session.blocks[blockIndex].rounds[3]?.title },
      ],
    };
  }
  if (scenario === "pu-fim" || scenario === "pu-xp") {
    return { ...base, stage: "finish", completedAt: now, workSecDone: 1260, shadowRoundsDone: 5, blockIndex: session.blocks.length - 1 };
  }
  return null;
}

function fixture(url) {
  const u = new URL(url);
  const p = u.pathname.replace(/^\/backend-api/, "");
  const pu = punchupFixture(p);
  if (pu !== undefined) return pu;
  if (globalThis.__scenario === "coach" || globalThis.__scenario === "coach-off") {
    if (p === "/program") return { program: { _id: "p1", name: "Programa", active: true, rotation: ["w-a"], optional: [], restRules: [], cycleWeeks: 4, startDate: iso } };
    if (p === "/program/next") return { program: { _id: "p1", name: "Programa", startDate: iso, cycleWeeks: 4 }, started: true, label: "CICLO 1 · SEMANA 2", next: coachWorkout, options: [coachWorkout], warnings: [], todaySession: coachSession, cycle: 1, week: 2, rirMin: 2, rirMax: 2, deload: false, volumeMultiplier: 1 };
    if (p === "/training-sessions/today") return coachSession;
    if (p === "/ai/status") return globalThis.__scenario === "coach" ? { configured: true, provider: "groq", model: "m", dailyLimit: 20, usedToday: 12, remaining: 8 } : { configured: false, provider: "groq", model: "m", dailyLimit: 20, usedToday: 0, remaining: 20 };
    if (p === "/ai/messages") return coachMessages;
    if (/^\/training-sessions\/[^/]+\/(start|pause)$/.test(p)) return coachSession;
    if (p === "/plateau/alerts") return { data: [], timestamp: iso };
    if (p.startsWith("/progression/chart/")) return { exerciseName: decodeURIComponent(p.split("/").pop()), seriesType: "work", chartData: [], statistics: { totalSessions: 0, maxWeight: 0, minWeight: 0, averageReps: 0, maxReps: 0 } };
  }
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
  if (p.startsWith("/program/week")) return { goal: 3, target: 3, done: 1, days: [] };
  return {};
}

async function shoot(browser, route, theme, name, { reduced = false, scenario = null, click = null, seed = null } = {}) {
  globalThis.__theme = theme;
  globalThis.__scenario = scenario;
  // Contexto novo por captura: sem cache persistido (IndexedDB) da anterior.
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  if (reduced) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  if (scenario === "pu-som") {
    // Som suspenso pelo celular: o contexto de áudio nunca volta a tocar.
    await page.evaluateOnNewDocument(() => {
      class Suspended {
        constructor() { this.state = "suspended"; this.currentTime = 0; this.destination = {}; }
        resume() { return Promise.resolve(); }
        close() { return Promise.resolve(); }
      }
      window.AudioContext = Suspended;
    });
  }
  if (scenario === "pu-offline") {
    await page.evaluateOnNewDocument(() => Object.defineProperty(navigator, "onLine", { get: () => false }));
  }
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on("response", (r) => { if (r.status() === 401) console.log("401", r.url()); });
  page.on("request", (req) => {
    const url = req.url();
    const isApi = url.startsWith(`${BASE}/backend-api/`) || (!url.startsWith(BASE) && !url.startsWith("data:"));
    if (isApi) {
      if (process.env.SHOTS_DEBUG) console.log(`[${name}] ${req.method()} ${url}`);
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
    (t, token, run) => {
      localStorage.setItem("loadup_theme", t);
      if (run) localStorage.setItem("loadup-punchup-run", JSON.stringify(run));
      if (token) {
        localStorage.setItem("loadup_token", token);
        localStorage.setItem("loadup_token_expires_at", String(Date.now() + 3600e3));
      } else {
        localStorage.removeItem("loadup_token");
      }
    },
    theme,
    route === "/login" ? null : TOKEN,
    seed,
  );
  await page.goto(`${BASE}${route}`, { waitUntil: "networkidle0" });
  // SHOTS_SAFE_TOP=47 simula a barra de status do iPhone no PWA (no Chrome a área segura é 0).
  if (process.env.SHOTS_SAFE_TOP) {
    await page.evaluate((px) => document.documentElement.style.setProperty("--safe-top", `${px}px`, "important"), process.env.SHOTS_SAFE_TOP);
  }
  await new Promise((r) => setTimeout(r, 1500));
  if (click) {
    // "text:Rótulo" acha o botão pelo texto; senão, pelo aria-label.
    const target = click.startsWith("text:")
      ? (await page.evaluateHandle((label) => [...document.querySelectorAll("button")].find((b) => b.textContent.includes(label)) || null, click.slice(5))).asElement()
      : await page.$(`[aria-label="${click}"]`);
    if (target) {
      await target.evaluate((el) => el.click());
      await new Promise((r) => setTimeout(r, 300));
      if (process.env.SHOTS_DEBUG) console.log(`[${name}] diálogos:`, await page.$$eval('[role="dialog"]', (els) => els.map((e) => e.getAttribute("aria-labelledby"))));
    }
    else console.log(`[${name}] sem o botão "${click}" em ${page.url()}`);
    await new Promise((r) => setTimeout(r, 1200));
  }
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  await context.close();
}

function cors() {
  return {
    "Access-Control-Allow-Origin": BASE,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "authorization, content-type, x-client-version",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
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
    args: ["--no-first-run", "--autoplay-policy=no-user-gesture-required"],
  });
  const list = (process.argv[3] || "login:dark,login:light,session/completed:dark,session/completed:light").split(",");
  // "rota:tema" ou "rota:tema:cenário" (coach = abre o Coach na Execução; coach-off = sem chave).
  for (const item of list) {
    const [route, theme, scenario] = item.split(":");
    const coach = scenario === "coach" || scenario === "coach-off";
    const puClick = {
      "pu-dor": "text:Senti dor",
      "pu-xp": "text:Enviar e ver XP",
      "pu-pular-toast": "text:Pular round",
      "pu-prova-pular": "text:Pular round",
    }[scenario];
    await shoot(browser, `/${route}`, theme, `${route.replace(/[\/?=]/g, "_")}-${theme}${scenario ? `-${scenario}` : ""}`, {
      scenario: scenario ?? null,
      click: coach && route === "train" ? "Perguntar ao Coach" : puClick ?? null,
      seed: scenario && scenario.startsWith("pu-") ? puRun(scenario) : null,
    });
  }
  await browser.close();
})();
