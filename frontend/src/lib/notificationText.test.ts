import { describe, expect, it } from "vitest";

import type { Notification } from "@/services/notificationService";

import { notificationText } from "./notificationText";

const base = { _id: "n1", read: false, createdAt: "2026-12-08T10:00:00Z" };

describe("notificationText", () => {
  it("alerta de faixa que veio da conclusão (inclusive da fila offline)", () => {
    const notif: Notification = {
      ...base,
      type: "rep_range",
      repRange: { alertType: "exceeded", exerciseName: "Agachamento", repsMin: 4, repsMax: 6, sessionId: "s1" },
    };
    expect(notificationText(notif)).toBe(
      "Agachamento: todas as séries no topo da faixa (4–6) em 2 treinos seguidos. Hora de subir a carga.",
    );
  });

  it("abaixo do mínimo", () => {
    const notif: Notification = {
      ...base,
      type: "rep_range",
      repRange: { alertType: "below_min", exerciseName: "Supino", repsMin: 8, repsMax: 10, sessionId: "s1" },
    };
    expect(notificationText(notif)).toContain("abaixo do mínimo da faixa (8–10)");
  });

  it("amizade continua igual", () => {
    expect(notificationText({ ...base, type: "friend_request", fromUserId: "u2", fromUserName: "Ana" })).toBe(
      "enviou um pedido de amizade",
    );
    expect(notificationText({ ...base, type: "friend_accepted", fromUserId: "u2", fromUserName: "Ana" })).toBe(
      "aceitou seu pedido de amizade",
    );
  });
});
