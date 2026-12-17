type Props = {
  name: string;
  tagline: string;
  /** Iniciales a mostrar si no hay símbolo, ej: "SH". */
  initials: string;
  /** Símbolo blanco con transparencia como data URL (ImageResponse no lee rutas de /public). */
  markSrc?: string;
  background: string;
  foreground: string;
  /** Alto de la imagen en px: el símbolo y los textos se escalan con él. */
  height: number;
};

/**
 * * Vista previa al compartir el enlace (WhatsApp, correo): símbolo y nombre del condominio con los
 * * colores del tema, para app/opengraph-image.tsx. Solo estilos en línea, como AppIconImage.
 */
export function ShareImage({ name, tagline, initials, markSrc, background, foreground, height }: Props) {
  const markSize = height * 0.42;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: height * 0.09,
        padding: `0 ${height * 0.16}px`,
        background,
        color: foreground,
      }}
    >
      {markSrc ? (
        // * <img> y no next/image: ImageResponse solo renderiza elementos HTML básicos.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={markSrc} alt="" width={markSize} height={markSize} />
      ) : (
        <div style={{ display: "flex", fontSize: markSize * 0.6, fontWeight: 600 }}>{initials}</div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: height * 0.03 }}>
        <div style={{ display: "flex", fontSize: height * 0.12, fontWeight: 700, lineHeight: 1.1 }}>{name}</div>
        <div style={{ display: "flex", fontSize: height * 0.055, opacity: 0.85 }}>{tagline}</div>
      </div>
    </div>
  );
}
