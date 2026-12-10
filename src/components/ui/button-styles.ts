/**
 * * Los dos botones de la app, iguales en todas partes (ver "Botones en computador" en docs/arquitectura.md):
 * * el principal (relleno) para la acción del formulario, el secundario (con borde) para lo demás, como
 * * "Cancelar", y el de peligro para quitar o borrar. Sirven en `<button>` y en `<Link>`. Nunca un "Cancelar" como enlace subrayado.
 */
const motion =
  "transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none";

const variants = {
  primary: "bg-primary text-primary-foreground not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground",
  // * Borde `muted/70`: el de los campos (`border-border`) no llega a 3:1 y el botón no se distinguía del fondo.
  secondary: "border border-muted/70 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15",
  // * Quitar o borrar algo (ej: una passkey): borde y texto rojos, con un fondo rojo suave al pasar el mouse.
  danger: "border border-danger text-danger not-disabled:hover:bg-danger/10",
} as const;

// * `sm`: accesos de página y botones junto a otros (texto chico); `md`: los de un formulario.
const sizes = { sm: "px-4 text-sm", md: "px-6" } as const;

export function buttonClass(variant: keyof typeof variants, size: keyof typeof sizes = "md"): string {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-full font-semibold ${sizes[size]} ${variants[variant]} ${motion}`;
}
