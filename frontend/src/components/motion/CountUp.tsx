"use client";

import { animate, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { countDuration } from "@/lib/motion";

interface CountUpProps {
  value: number;
  /** Formata o número mostrado (casas, vírgula). Padrão: inteiro. */
  format?: (n: number) => string;
  /** Conta a partir daqui ao aparecer (resumo do treino); sem isso, só ao mudar. */
  from?: number;
}

/**
 * Número que conta ao mudar (cargas, uso do Coach, resumo). Primeira
 * pintura já com o valor; sem movimento com prefers-reduced-motion.
 */
export function CountUp({ value, format = (n) => String(Math.round(n)), from: startAt }: CountUpProps) {
  const pathname = usePathname() ?? "";
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(startAt ?? value);
  const from = useRef(startAt ?? value);

  useEffect(() => {
    const start = from.current;
    from.current = value;
    const duration = reduce ? 0 : countDuration(pathname, value - start);
    if (!duration) {
      setShown(value);
      return;
    }
    const controls = animate(start, value, { duration, ease: [0.2, 0.8, 0.2, 1], onUpdate: setShown });
    return () => controls.stop();
  }, [value, reduce, pathname]);

  return <>{format(shown)}</>;
}
