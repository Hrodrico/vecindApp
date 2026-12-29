"use client";

import type { ResultAction } from "@/components/ui/action-result";
import { TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { SettingsButton } from "@/components/ui/SettingsButton";
import { useSettingsForm } from "@/components/ui/useSettingsForm";

type Props = {
  controllerName: string | null;
  contactEmail: string | null;
  /** Nombre que usa el aviso si el campo queda vacío ("la comunidad de copropietarios de …"). */
  defaultController: string;
  maxName: number;
  /** Recibe `controllerName` y `contactEmail` (vacíos, los borra). */
  action: ResultAction;
};

/** Responsable de los datos y el correo para ejercer los derechos, que publica el aviso de privacidad. */
export function PrivacyContactForm({ controllerName, contactEmail, defaultController, maxName, action }: Props) {
  const { state, form, button } = useSettingsForm(action);

  return (
    <form {...form} className="space-y-4">
      <TextField
        id="privacy-controller"
        name="controllerName"
        label="Responsable de los datos"
        defaultValue={controllerName ?? ""}
        placeholder={defaultController}
        maxLength={maxName}
        autoComplete="organization"
        hint="El nombre legal de la comunidad. Vacío, el aviso dice el que se ve de ejemplo."
      />
      <TextField
        id="privacy-email"
        name="contactEmail"
        type="email"
        label="Correo para ejercer los derechos"
        defaultValue={contactEmail ?? ""}
        placeholder="administracion@ejemplo.cl"
        autoComplete="off"
        hint="Donde los vecinos y las visitas piden ver, corregir o borrar sus datos. Se publica en el aviso."
      />
      <FormMessage state={state} />
      <SettingsButton {...button}>Guardar</SettingsButton>
    </form>
  );
}
