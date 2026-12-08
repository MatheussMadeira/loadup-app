"use client";

import { useEffect, useId, useState } from "react";

import { strings } from "@/constants/strings";
import { useLogin } from "@/hooks/useAuth";
import { API_BASE_URL } from "@/lib/authSession";

import { StyledError, StyledField, StyledForm, StyledInput, StyledNotice, StyledSubmit, StyledSwitch } from "../../styles";
import { PasswordField } from "../PasswordField";

export default function LoginForm({ notice, onSwitch }: { notice?: React.ReactNode; onSwitch: () => void }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = useLogin();
  const [expired, setExpired] = useState(false);

  // Lido no efeito (e não com useSearchParams) para a página de login seguir
  // estática, sem precisar de Suspense.
  useEffect(() => {
    setExpired(new URLSearchParams(window.location.search).get("expired") === "1");
  }, []);

  // Acorda a API (Render free leva 30–50 s) enquanto a pessoa digita: o login
  // é uma mutação e não tem nova tentativa automática.
  useEffect(() => {
    void fetch(`${API_BASE_URL}/health`, { cache: "no-store" }).catch(() => undefined);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate({ email, password });
  };

  return (
    <StyledForm onSubmit={handleSubmit}>
      {notice}
      {expired && !login.error && (
        <StyledNotice role="status">
          Sua sessão expirou. Entre de novo: séries salvas no aparelho serão enviadas em seguida.
        </StyledNotice>
      )}

      <StyledField>
        <label htmlFor={`${id}-email`}>{strings.auth.emailLabel}</label>
        <StyledInput
          id={`${id}-email`}
          type="email"
          inputMode="email"
          placeholder={strings.auth.emailPlaceholder}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          aria-invalid={login.error ? true : undefined}
        />
      </StyledField>

      <PasswordField
        id={`${id}-password`}
        label={strings.auth.passwordLabel}
        value={password}
        onChange={setPassword}
        placeholder="Sua senha"
        autoComplete="current-password"
        invalid={!!login.error}
      />

      {login.error && <StyledError role="alert">{login.error.message || strings.auth.errorGeneric}</StyledError>}

      <StyledSubmit type="submit" disabled={login.isPending} aria-busy={login.isPending || undefined}>
        {login.isPending ? "Entrando..." : strings.auth.loginButton}
      </StyledSubmit>

      <StyledSwitch>
        Ainda não tem conta?{" "}
        <button type="button" onClick={onSwitch}>
          Criar conta
        </button>
      </StyledSwitch>
    </StyledForm>
  );
}
