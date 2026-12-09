"use client";

import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { pageEnter } from "@/lib/motion";

/**
 * Entrada curta da tela ao trocar de rota: deslize + fade entre as abas,
 * fade nas outras telas, nada na Execução. Só opacidade e translateX (o
 * motion deixa transform "none" no fim, então nada fixo da tela se mexe
 * depois dos 200 ms).
 */
export function PageMotion({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const previous = useRef<string | null>(null);
  const enter = pageEnter(previous.current, pathname);

  useEffect(() => {
    previous.current = pathname;
  }, [pathname]);

  if (!enter) return <>{children}</>;
  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, x: enter.x }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: enter.duration, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}
