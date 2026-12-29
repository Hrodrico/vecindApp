import type { ReactNode } from "react";
import { buttonClass, offButtonClass } from "@/components/ui/button-styles";

type Props = {
  /** De `useSettingsForm`. */
  changed: boolean;
  pending: boolean;
  children: ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
};

/**
 * Botón de guardar de un formulario de ajustes: apagado mientras no haya cambios.
 * * `aria-disabled` y no `disabled`: quien usa teclado llega a él y no pierde el foco al guardar.
 */
export function SettingsButton({
  changed,
  pending,
  children,
  variant = "primary",
  className = "w-full sm:w-auto",
}: Props) {
  const on = changed && !pending;
  return (
    <button
      type="submit"
      aria-disabled={!on}
      className={`${on ? buttonClass(variant) : offButtonClass(variant)} ${className}`}
    >
      {pending ? "Guardando…" : children}
    </button>
  );
}
