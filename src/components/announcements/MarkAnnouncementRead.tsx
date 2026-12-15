"use client";

import { startTransition, useEffect } from "react";

type Props = { id: string; action: (id: string) => Promise<void> };

/**
 * Marca el aviso como leído al abrirlo.
 * ! Desde el navegador y no al renderizar: Next carga por adelantado la página al ver su enlace, y quedaría como
 * ! leído por gente que nunca lo abrió.
 */
export function MarkAnnouncementRead({ id, action }: Props) {
  useEffect(() => {
    startTransition(() => action(id));
  }, [id, action]);
  return null;
}
