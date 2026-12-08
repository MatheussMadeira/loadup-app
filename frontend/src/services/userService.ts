import { apiClient } from "@/lib/apiClient";
import type { ThemePreference } from "@/styles/theme";

export interface UserSearchResult {
  _id: string;
  name: string;
  isPublic: boolean;
}

export interface UserProfile {
  _id: string;
  name: string;
  isPublic: boolean;
  createdAt: string;
}

/** O próprio perfil (GET /users/me). */
export interface OwnProfile extends UserProfile {
  email: string;
  themePreference?: ThemePreference;
}

export const userService = {
  search(name: string): Promise<UserSearchResult[]> {
    return apiClient.get<UserSearchResult[]>(
      `/users/search?name=${encodeURIComponent(name)}`,
    );
  },

  getMe(): Promise<OwnProfile> {
    return apiClient.get<OwnProfile>("/users/me");
  },

  updateProfile(data: {
    name?: string;
    isPublic?: boolean;
    themePreference?: ThemePreference;
  }): Promise<OwnProfile> {
    return apiClient.patch<OwnProfile>("/users/me", data);
  },

  getProfile(userId: string): Promise<UserProfile> {
    return apiClient.get<UserProfile>(`/users/${userId}/profile`);
  },
};
