import type { EngineEventType } from "./engine";

/**
 * Sons do round em Web Audio, gerados na hora (sem arquivo para baixar):
 * sino, 3 sinos, dois toques secos (10 s finais), bipes 3-2-1 e bipe duplo
 * agudo (troca de segmento). O celular suspende o áudio quando o app sai de
 * cena; para reativar, um contexto novo criado dentro de um toque. Enquanto
 * isso, a tela mostra a faixa "Som pausado pelo celular".
 */

type Ctx = Pick<AudioContext, "state" | "currentTime" | "destination" | "resume" | "close" | "createOscillator" | "createGain">;
export type AudioContextFactory = () => Ctx | null;

const defaultFactory: AudioContextFactory = () => {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return AC ? new AC() : null;
};

export type AudioStatus = "running" | "suspended" | "unavailable";

export interface PunchupAudio {
  status(): AudioStatus;
  /** Dentro de um toque: retoma ou recria o contexto. */
  unlock(): Promise<AudioStatus>;
  play(type: EngineEventType, opts?: { n?: number }): void;
  setVolume(volume: number): void;
  close(): void;
}

export function createPunchupAudio(factory: AudioContextFactory = defaultFactory, initialVolume = 0.8): PunchupAudio {
  let ctx: Ctx | null = null;
  let volume = initialVolume;

  const status = (): AudioStatus => (!ctx ? "unavailable" : ctx.state === "running" ? "running" : "suspended");

  function tone(freq: number, start: number, duration: number, gain: number, type: OscillatorType = "sine") {
    if (!ctx || ctx.state !== "running" || volume <= 0) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
    const t0 = ctx.currentTime + start;
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * volume), t0 + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  function bell(start: number) {
    // Sino de ringue: fundamental com parciais inarmônicos e decaimento longo.
    tone(830, start, 1.4, 0.5);
    tone(830 * 2.76, start, 0.9, 0.18);
    tone(830 * 5.4, start, 0.5, 0.08);
  }

  return {
    status,
    async unlock() {
      if (ctx && ctx.state !== "running") {
        try {
          await ctx.resume();
        } catch {
          // segue para o contexto novo
        }
      }
      if (!ctx || ctx.state !== "running") {
        try {
          await ctx?.close();
        } catch {
          // contexto antigo já fechado
        }
        ctx = factory();
        try {
          await ctx?.resume();
        } catch {
          // sem permissão: continua suspenso
        }
      }
      return status();
    },
    play(type, opts = {}) {
      switch (type) {
        case "bell":
          bell(0);
          break;
        case "bell3":
          bell(0);
          bell(0.4);
          bell(0.8);
          break;
        case "last10":
          tone(1800, 0, 0.04, 0.6, "square");
          tone(1800, 0.16, 0.04, 0.6, "square");
          break;
        case "beep":
          tone(opts.n === 1 ? 1320 : 990, 0, 0.14, 0.5, "triangle");
          break;
        case "segment":
          tone(1760, 0, 0.08, 0.5, "triangle");
          tone(1760, 0.13, 0.08, 0.5, "triangle");
          break;
        default:
          break;
      }
    },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, v));
    },
    close() {
      void ctx?.close().catch(() => undefined);
      ctx = null;
    },
  };
}

let shared: PunchupAudio | null = null;

/**
 * Um contexto para o app inteiro: criado no toque de "Começar aquecimento"
 * (o navegador só libera o som dentro de um gesto) e usado pelo round depois.
 */
export function getPunchupAudio(): PunchupAudio {
  if (!shared) shared = createPunchupAudio();
  return shared;
}
