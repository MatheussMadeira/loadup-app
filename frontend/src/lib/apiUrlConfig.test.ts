import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { resolveApiUrl, isLocalHost, LOCAL_API_URL } = require("../../apiUrl.config.js") as {
  resolveApiUrl: (input: { configured?: string; isVercel: boolean }) => { url: string; overridden: boolean };
  isLocalHost: (hostname: string) => boolean;
  LOCAL_API_URL: string;
};

const PROD = "https://loadup-app-4aev.onrender.com";

describe("URL da API no build", () => {
  it("fora da Vercel, a API de produção vira a local", () => {
    expect(resolveApiUrl({ configured: PROD, isVercel: false })).toEqual({ url: LOCAL_API_URL, overridden: true });
    expect(resolveApiUrl({ configured: "https://qualquer.exemplo.com/", isVercel: false }).url).toBe(LOCAL_API_URL);
  });

  it("sem URL, o padrão é a API local", () => {
    expect(resolveApiUrl({ configured: undefined, isVercel: false })).toEqual({ url: LOCAL_API_URL, overridden: false });
    expect(resolveApiUrl({ configured: "  ", isVercel: false }).url).toBe(LOCAL_API_URL);
  });

  it("URL local ou da rede de casa passa como está", () => {
    expect(resolveApiUrl({ configured: "http://localhost:4000", isVercel: false })).toEqual({ url: "http://localhost:4000", overridden: false });
    expect(resolveApiUrl({ configured: "http://192.168.0.12:3000/", isVercel: false }).url).toBe("http://192.168.0.12:3000");
  });

  it("URL inválida cai na local", () => {
    expect(resolveApiUrl({ configured: "nada", isVercel: false })).toEqual({ url: LOCAL_API_URL, overridden: true });
  });

  it("na Vercel, a URL configurada é usada", () => {
    expect(resolveApiUrl({ configured: `${PROD}/`, isVercel: true })).toEqual({ url: PROD, overridden: false });
  });

  it("hosts locais", () => {
    for (const host of ["localhost", "127.0.0.1", "10.0.0.5", "172.20.1.1", "192.168.1.9", "mac.local", "[::1]"]) {
      expect(isLocalHost(host)).toBe(true);
    }
    for (const host of ["loadup-app-4aev.onrender.com", "172.32.0.1", "8.8.8.8", "localhost.evil.com"]) {
      expect(isLocalHost(host)).toBe(false);
    }
  });
});
