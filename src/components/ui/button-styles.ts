/**
 * * Los dos botones de la app, iguales en todas partes (ver "Botones en computador" en docs/calidad.md):
 * * el principal (relleno) para la acción del formulario, el secundario (con borde) para lo demás, como
 * * "Cancelar", y el de peligro para quitar o borrar. Sirven en `<button>` y en `<Link>`. Nunca un "Cancelar" como enlace subrayado.
 */
const motion =
  "transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none";

const variants = {
  primary: "bg-primary text-primary-foreground not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground",
  // * Borde `control`, como los campos: `border-border` no llega a 3:1 y el botón no se distinguía del fondo.
  secondary: "border border-control not-disabled:hover:border-accent not-disabled:hover:bg-accent/15",
  // * Quitar o borrar algo (ej: una passkey): borde y texto rojos; al pasar el mouse se invierte (rojo con letras blancas).
  danger: "border border-danger text-danger not-disabled:hover:bg-danger not-disabled:hover:text-danger-foreground",
  /**
   * * Confirmar algo que deja a todos fuera o no se deshace (ej: encender el modo mantención): relleno en rojo; al pasar
   * * el mouse se invierte (fondo claro con borde y letras rojas).
   */
  dangerSolid:
    "border border-danger bg-danger text-danger-foreground not-disabled:hover:bg-background not-disabled:hover:text-danger",
} as const;

// * `sm`: accesos de página y botones junto a otros (texto chico); `md`: los de un formulario.
const sizes = { sm: "px-4 text-sm", md: "px-6" } as const;

const base = "inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-full font-semibold";

export function buttonClass(variant: keyof typeof variants, size: keyof typeof sizes = "md"): string {
  return `${base} ${sizes[size]} ${variants[variant]} ${motion}`;
}

/** El mismo botón apagado con `aria-disabled`, sin efectos al pasar el mouse (ver `SettingsButton`). */
export function offButtonClass(variant: "primary" | "secondary"): string {
  const look = variant === "primary" ? "bg-primary text-primary-foreground" : "border border-control";
  return `${base} ${sizes.md} ${look} cursor-not-allowed opacity-50 transition duration-200`;
}
