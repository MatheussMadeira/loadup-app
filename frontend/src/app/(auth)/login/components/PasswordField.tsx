"use client";

import { useState } from "react";

import { StyledControl, StyledField, StyledInput, StyledToggle } from "../styles";

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete: "current-password" | "new-password";
  invalid?: boolean;
}

/** Campo de senha com mostrar/ocultar (alvo de 44 px dentro do campo). */
export function PasswordField({ id, label, value, onChange, placeholder, autoComplete, invalid }: PasswordFieldProps) {
  const [show, setShow] = useState(false);
  return (
    <StyledField>
      <label htmlFor={id}>{label}</label>
      <StyledControl>
        <StyledInput
          id={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
          minLength={6}
          aria-invalid={invalid || undefined}
        />
        <StyledToggle
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? "Ocultar senha" : "Mostrar senha"}
          aria-pressed={show}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {show && <path d="M3 3l18 18" />}
          </svg>
        </StyledToggle>
      </StyledControl>
    </StyledField>
  );
}
