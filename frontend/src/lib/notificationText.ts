import type { Notification } from "@/services/notificationService";

/** Texto da notificação no sino. Amizade: só a ação (o nome vem à parte). */
export function notificationText(notif: Notification): string {
  if (notif.type === "rep_range" && notif.repRange) {
    const { exerciseName, repsMin, repsMax, alertType } = notif.repRange;
    const range = `${repsMin}–${repsMax}`;
    return alertType === "exceeded"
      ? `${exerciseName}: todas as séries no topo da faixa (${range}) em 2 treinos seguidos. Hora de subir a carga.`
      : `${exerciseName}: séries abaixo do mínimo da faixa (${range}). Considere reduzir a carga.`;
  }
  return notif.type === "friend_request" ? "enviou um pedido de amizade" : "aceitou seu pedido de amizade";
}
