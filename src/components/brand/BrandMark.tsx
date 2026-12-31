type Props = {
  /** Símbolo blanco con transparencia (`config.branding.mark`). */
  src: string;
  /** Tamaño y color: el color sale del fondo, ej: "h-8 w-8 bg-primary". */
  className: string;
};

/**
 * El símbolo del condominio en el color del tema: la forma sale del PNG (máscara) y el color del fondo, así se ve
 * en modo claro y oscuro con la paleta de cualquier condominio. Decorativo: el nombre va al lado.
 */
export function BrandMark({ src, className }: Props) {
  return (
    <span
      aria-hidden
      data-brand-mark
      className={`shrink-0 forced-colors:bg-[CanvasText] ${className}`}
      style={{ maskImage: `url(${src})`, maskSize: "contain", maskRepeat: "no-repeat", maskPosition: "center" }}
    />
  );
}
