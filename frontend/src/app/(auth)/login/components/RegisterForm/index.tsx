"use client";

import { useId, useState } from "react";

import { strings } from "@/constants/strings";
import { useRegister } from "@/hooks/useAuth";

import { StyledError, StyledField, StyledForm, StyledInput, StyledSubmit, StyledSwitch } from "../../styles";
import { PasswordField } from "../PasswordField";

interface RegisterFormProps {
  onSuccess: () => void;
  onSwitch: () => void;
}

export default function RegisterForm({ onSuccess, onSwitch }: RegisterFormProps) {
  const id = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwMismatch, setPwMismatch] = useState(false);
  const register = useRegister({ onSuccess });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setPwMismatch(true);
      return;
    }
    setPwMismatch(false);
    register.mutate({ name, email, password });
  };

  const error = pwMismatch ? strings.auth.errorPasswordMismatch : register.error ? register.error.message || strings.auth.errorGeneric : null;

  return (
    <StyledForm onSubmit={handleSubmit}>
      <StyledField>
        <label htmlFor={`${id}-name`}>{strings.auth.nameLabel}</label>
        <StyledInput
          id={`${id}-name`}
          type="text"
          placeholder={strings.auth.namePlaceholder}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoComplete="name"
        />
      </StyledField>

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
        />
      </StyledField>

      <PasswordField
        id={`${id}-password`}
        label={strings.auth.passwordLabel}
        value={password}
        onChange={setPassword}
        placeholder={strings.auth.passwordPlaceholder}
        autoComplete="new-password"
      />

      <PasswordField
        id={`${id}-confirm`}
        label={strings.auth.confirmPasswordLabel}
        value={confirmPassword}
        onChange={(v) => {
          setConfirmPassword(v);
          setPwMismatch(false);
        }}
        placeholder={strings.auth.confirmPasswordPlaceholder}
        autoComplete="new-password"
        invalid={pwMismatch}
      />

      {error && <StyledError role="alert">{error}</StyledError>}

      <StyledSubmit type="submit" disabled={register.isPending} aria-busy={register.isPending || undefined}>
        {register.isPending ? "Criando..." : strings.auth.registerButton}
      </StyledSubmit>

      <StyledSwitch>
        Já tem conta?{" "}
        <button type="button" onClick={onSwitch}>
          Entrar
        </button>
      </StyledSwitch>
    </StyledForm>
  );
}
