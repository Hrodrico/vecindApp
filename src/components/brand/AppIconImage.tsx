type Props = {
  /** Iniciales a mostrar si no hay símbolo, ej: "SH". */
  initials: string;
  /** Símbolo blanco con transparencia como data URL (ImageResponse no lee rutas de /public). */
  markSrc?: string;
  background: string;
  foreground: string;
  /** Lado del ícono en px. */
  size: number;
};

/**
 * Ícono de la app para ImageResponse (app/icon.tsx, app/apple-icon.tsx). Solo admite estilos
 * en línea: ImageResponse no procesa clases de Tailwind, por eso los colores llegan por props.
 */
export function AppIconImage({ initials, markSrc, background, foreground, size }: Props) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background,
        color: foreground,
        fontSize: size * 0.42,
        fontWeight: 600,
        letterSpacing: size * 0.02,
      }}
    >
      {markSrc ? (
        // * <img> y no next/image: ImageResponse solo renderiza elementos HTML básicos.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={markSrc} alt="" width={size * 0.64} height={size * 0.64} />
      ) : (
        initials
      )}
    </div>
  );
}

/** Iniciales de un nombre: "Santa Herminia" → "SH". */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => /^\p{Lu}/u.test(word))
    .slice(0, 2)
    .map((word) => word[0])
    .join("");
}
