"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { queryClient as globalQueryClient } from "@/lib/queryClient";
import { clearPersistedQueryCache } from "@/lib/queryPersister";
import { recordQueue } from "@/lib/recordQueue";
import { tokenStorage } from "@/lib/tokenStorage";
import { authService } from "@/services/authService";
import { LoginPayload, RegisterPayload } from "@/types";

export function useLogin() {
  const qc = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: (payload: LoginPayload) => authService.login(payload),
    onSuccess: (data) => {
      authService.storeToken(data);
      authService.storeName(data);
      qc.invalidateQueries();
      router.push("/home");
    },
  });
}

export function useRegister(options?: { onSuccess?: () => void }) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (payload: RegisterPayload) => authService.register(payload),
    onSuccess: () => {
      qc.invalidateQueries();
      options?.onSuccess?.();
    },
  });
}

export function useLogout() {
  const router = useRouter();

  return async function logout() {
    // Antes de sair, uma última tentativa de mandar séries guardadas no
    // aparelho (com limite, para o botão não travar sem rede). O que não for
    // enviado continua na fila e sai no próximo login desse usuário.
    const userId = tokenStorage.getUserId();
    if (userId) {
      await Promise.race([
        recordQueue.drain(userId).catch(() => undefined),
        new Promise((r) => setTimeout(r, 4000)),
      ]);
    }
    await authService.logout();
    tokenStorage.clear();
    globalQueryClient.clear();
    // O cache tambem vive em disco agora — limpar so a memoria deixaria os
    // dados do usuario anterior serem reidratados no proximo login.
    void clearPersistedQueryCache();
    router.push("/login");
  };
}
