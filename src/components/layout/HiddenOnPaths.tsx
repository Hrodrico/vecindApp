"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

type Props = {
  /** Pantallas enfocadas, sin menú (ej: el turno de la caseta). */
  paths: readonly string[];
  children: ReactNode;
};

/**
 * Oculta lo que envuelve (la navegación) en pantallas enfocadas: ahí solo se hace una cosa y el menú distrae
 * (en el turno, sería una forma de saltarse la identificación sin decirlo).
 */
export function HiddenOnPaths({ paths, children }: Props) {
  const pathname = usePathname();
  return paths.includes(pathname) ? null : children;
}
