"use client";

import { GlassSheet } from "@/components/ui";
import { useScrollLock } from "@/hooks/useScrollLock";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
}

/**
 * Modal antigo das telas de edição (ficha, programa, histórico): na fase R
 * vira a sheet de vidro do sistema (SPEC: sheets são vidro, cards são
 * sólidos), com a mesma API para quem já usava.
 */
export default function Modal({ isOpen, onClose, children, title }: ModalProps) {
  useScrollLock(isOpen);
  return (
    <GlassSheet open={isOpen} onClose={onClose} title={title ?? ""}>
      {children}
    </GlassSheet>
  );
}
