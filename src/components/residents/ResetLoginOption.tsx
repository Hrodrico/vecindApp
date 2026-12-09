"use client";

import type { MenuAction } from "@/components/ui/ActionMenu";
import { ConfirmForm } from "./ConfirmForm";
import type { ResidentAction } from "./types";

/**
 * Opción "Restablecer ingreso seguro" del menú ⋮ de una persona (perdió el celular): solo si tiene app de
 * códigos o passkeys (`secureLogin`, ya redactado) y quien mira puede restablecerlo (`action`).
 */
export function resetLoginOption(
  person: { id: string; name: string; secureLogin?: string; isSelf: boolean },
  action: ResidentAction | undefined,
): MenuAction | undefined {
  if (!person.secureLogin || !action || person.isSelf) return undefined;
  return {
    id: "reset-login",
    label: "Restablecer ingreso seguro",
    panel: (
      <ConfirmForm
        action={action}
        fields={{ personId: person.id }}
        title={`¿Restablecer el ingreso seguro de ${person.name}?`}
        text={`Si ${person.name} perdió el celular: se borran su ${person.secureLogin}. Vuelve a entrar con el código del correo y las configura de nuevo en Mi Perfil. Le avisamos por correo.`}
        button="Sí, restablecer"
      />
    ),
  };
}
