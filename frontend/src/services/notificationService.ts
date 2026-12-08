import { apiClient } from "@/lib/apiClient";

export interface Notification {
  _id: string;
  type: "friend_request" | "friend_accepted" | "rep_range";
  /** Só nas de amizade. */
  fromUserId?: string;
  fromUserName?: string;
  /** rep_range: alerta de faixa de repetição da conclusão do treino. */
  repRange?: {
    alertType: "exceeded" | "below_min";
    exerciseName: string;
    repsMin: number;
    repsMax: number;
    sessionId: string;
  };
  friendshipId?: string;
  read: boolean;
  createdAt: string;
}

export const notificationService = {
  getAll(): Promise<Notification[]> {
    // include=rep_range: o backend só manda o tipo novo para quem sabe mostrar.
    return apiClient.get<Notification[]>("/notifications?include=rep_range");
  },

  getUnreadCount(): Promise<{ count: number }> {
    return apiClient.get<{ count: number }>("/notifications/unread-count?include=rep_range");
  },

  markAsRead(id: string): Promise<Notification> {
    return apiClient.patch<Notification>(`/notifications/${id}/read`, {});
  },

  markAllAsRead() {
    return apiClient.patch("/notifications/read-all", {});
  },
};
