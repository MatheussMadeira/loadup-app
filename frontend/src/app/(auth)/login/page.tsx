"use client";

import { useState } from "react";

import { LogoSymbol } from "@/components/brand/LogoSymbol";
import { strings } from "@/constants/strings";

import LoginForm from "./components/LoginForm";
import RegisterForm from "./components/RegisterForm";
import { StyledBrand, StyledHeadline, StyledLead, StyledSuccess, StyledWordmark } from "./styles";

type Mode = "login" | "register";

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>("login");
  const [registerSuccess, setRegisterSuccess] = useState(false);

  const switchTo = (next: Mode) => {
    setMode(next);
    setRegisterSuccess(false);
  };

  return (
    <>
      <StyledBrand>
        <StyledWordmark>
          <LogoSymbol size={44} />
          <span>
            LOAD<b>UP</b>
          </span>
        </StyledWordmark>
        <StyledHeadline>
          Força que
          <br />
          vira soco
        </StyledHeadline>
        <StyledLead>
          {mode === "login"
            ? "Entre para continuar a fila de onde você parou."
            : "Crie a conta e monte o programa ou a ficha da semana."}
        </StyledLead>
      </StyledBrand>

      {mode === "login" ? (
        <LoginForm
          onSwitch={() => switchTo("register")}
          notice={registerSuccess ? <StyledSuccess role="status">{strings.auth.registerSuccess}</StyledSuccess> : null}
        />
      ) : (
        <RegisterForm
          onSwitch={() => switchTo("login")}
          onSuccess={() => {
            setMode("login");
            setRegisterSuccess(true);
          }}
        />
      )}
    </>
  );
}
