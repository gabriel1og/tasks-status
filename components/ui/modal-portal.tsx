"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Renderiza o modal direto no <body>, para que o overlay cubra a tela inteira,
 * inclusive o header fixo e a sidebar, sem depender do layout da página.
 * Exemplo: <ModalPortal><div className="fixed inset-0">...</div></ModalPortal>.
 */
export function ModalPortal({ children }: { children: ReactNode }) {
  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(children, document.body);
}
