"use client";

import { createContext, useContext } from "react";

/** Larguras da sidebar no desktop, em px (Tailwind w-20 e w-64). */
export const SIDEBAR_COLLAPSED_WIDTH = 80;
export const SIDEBAR_EXPANDED_WIDTH = 256;

/** Duração da animação da sidebar e do conteúdo; igual à classe duration-200. */
export const SIDEBAR_TRANSITION_MS = 200;

export type SidebarLayout = {
  /** Largura final da sidebar no desktop; null fora do AppShell. */
  sidebarWidth: number | null;
  /** true enquanto a sidebar e o conteúdo animam a troca de largura. */
  isSidebarTransitioning: boolean;
};

const SidebarLayoutContext = createContext<SidebarLayout>({
  sidebarWidth: null,
  isSidebarTransitioning: false,
});

export const SidebarLayoutProvider = SidebarLayoutContext.Provider;

/**
 * Estado da sidebar para componentes que adaptam o layout à largura disponível.
 * Exemplo: const { sidebarWidth, isSidebarTransitioning } = useSidebarLayout().
 */
export function useSidebarLayout() {
  return useContext(SidebarLayoutContext);
}
