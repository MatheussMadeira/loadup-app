import { describe, expect, it, vi } from "vitest";

import { createPunchupAudio } from "./audio";
import { createPunchupVoice, pickPortugueseVoice } from "./voice";
import { createWakeLock } from "./wakeLock";

function fakeCtx(state: AudioContextState, resumeWorks: boolean) {
  const ctx = {
    state,
    currentTime: 0,
    destination: {},
    resume: vi.fn(async () => {
      if (resumeWorks) ctx.state = "running";
    }),
    close: vi.fn(async () => {
      ctx.state = "closed";
    }),
    createOscillator: vi.fn(() => ({
      type: "sine",
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    })),
    createGain: vi.fn(() => ({
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
    })),
  };
  return ctx;
}

describe("som do round", () => {
  it("sem contexto: indisponível; no toque cria e retoma", async () => {
    const ctx = fakeCtx("suspended", true);
    const audio = createPunchupAudio(() => ctx as never);
    expect(audio.status()).toBe("unavailable");
    expect(await audio.unlock()).toBe("running");
    audio.play("bell3");
    expect(ctx.createOscillator).toHaveBeenCalledTimes(9);
  });

  it("som suspenso pelo celular: mostra a faixa e, no toque, cria um contexto novo", async () => {
    const first = fakeCtx("suspended", true);
    const second = fakeCtx("suspended", true);
    const factory = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
    const audio = createPunchupAudio(factory as never);
    await audio.unlock();
    expect(audio.status()).toBe("running");
    // App foi para segundo plano: o sistema suspende e o resume sem toque não funciona.
    first.state = "interrupted" as AudioContextState;
    first.resume.mockImplementation(async () => undefined);
    expect(audio.status()).toBe("suspended");
    audio.play("bell");
    expect(first.createOscillator).toHaveBeenCalledTimes(0);
    expect(await audio.unlock()).toBe("running");
    expect(first.close).toHaveBeenCalled();
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it("volume zero não toca", async () => {
    const ctx = fakeCtx("running", true);
    const audio = createPunchupAudio(() => ctx as never, 0);
    await audio.unlock();
    audio.play("segment");
    expect(ctx.createOscillator).not.toHaveBeenCalled();
  });
});

describe("voz dos combos", () => {
  it("prefere pt-BR, depois qualquer pt", () => {
    const v = (lang: string) => ({ lang }) as SpeechSynthesisVoice;
    expect(pickPortugueseVoice([v("en-US"), v("pt-PT"), v("pt-BR")])?.lang).toBe("pt-BR");
    expect(pickPortugueseVoice([v("en-US"), v("pt-PT")])?.lang).toBe("pt-PT");
    expect(pickPortugueseVoice([v("en-US")])).toBeNull();
  });

  it("fala o combo em português e cancela o anterior", () => {
    const spoken: string[] = [];
    const synth = { speak: vi.fn((u: { text: string }) => spoken.push(u.text)), cancel: vi.fn(), getVoices: () => [] };
    class U {
      lang = "";
      voice: unknown = null;
      rate = 1;
      constructor(public text: string) {}
    }
    const voice = createPunchupVoice(synth as never, U as never);
    voice.sayCombo("1-2-3b");
    expect(spoken).toEqual(["jab, direto, cruzado de esquerda no corpo"]);
    expect(synth.cancel).toHaveBeenCalled();
    expect(voice.hasPortuguese()).toBe(false);
  });

  it("chamada na velocidade escolhida (padrão 1,1; fora da faixa é limitada)", () => {
    const rates: number[] = [];
    const synth = { speak: vi.fn((u: { rate: number }) => rates.push(u.rate)), cancel: vi.fn(), getVoices: () => [] };
    class U {
      lang = "";
      voice: unknown = null;
      rate = 1;
      constructor(public text: string) {}
    }
    const voice = createPunchupVoice(synth as never, U as never);
    voice.sayCall("jab");
    voice.setCallRate(0.85);
    voice.sayCall("jab");
    voice.say("Bom treino");
    voice.setCallRate(5);
    voice.sayCall("jab");
    voice.setCallRate(null);
    voice.sayCall("jab");
    expect(rates).toEqual([1.1, 0.85, 0.85, 1.6, 1.1]);
  });

  it("sem speechSynthesis: não quebra", () => {
    const voice = createPunchupVoice(null, null);
    expect(voice.available()).toBe(false);
    expect(() => voice.sayCombo("1")).not.toThrow();
  });
});

describe("tela acesa", () => {
  it("pede a trava e pede de novo ao voltar ao app", async () => {
    let released = false;
    const listeners: Record<string, () => void> = {};
    const sentinel = {
      get released() {
        return released;
      },
      release: vi.fn(async () => {
        released = true;
      }),
      addEventListener: (_: string, fn: () => void) => {
        listeners.release = fn;
      },
    };
    const api = { request: vi.fn(async () => sentinel) };
    const docListeners: Record<string, () => void> = {};
    const doc = {
      visibilityState: "visible" as DocumentVisibilityState,
      addEventListener: (t: string, fn: () => void) => {
        docListeners[t] = fn;
      },
      removeEventListener: vi.fn(),
    };
    const lock = createWakeLock(api, doc as never);
    const changes: boolean[] = [];
    lock.keepOnVisible((a) => changes.push(a));
    expect(await lock.acquire()).toBe(true);
    expect(lock.active()).toBe(true);
    // O sistema solta a trava ao sair de cena.
    released = true;
    listeners.release();
    expect(lock.active()).toBe(false);
    docListeners.visibilitychange();
    await Promise.resolve();
    expect(api.request).toHaveBeenCalledTimes(2);
    expect(changes).toEqual([true, false, true]);
  });

  it("sem suporte: segue sem travar", async () => {
    const lock = createWakeLock(null, null);
    expect(lock.supported()).toBe(false);
    expect(await lock.acquire()).toBe(false);
  });
});
