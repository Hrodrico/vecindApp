type Props = {
  /** Nombre del producto, ej: "Comunitara". */
  name: string;
  year: number;
};

/** Pie con el derecho de autor del producto, discreto: la pantalla es de la comunidad. */
export function ProductCopyright({ name, year }: Props) {
  return (
    <footer className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-xs text-muted">
      © {year} {name}
    </footer>
  );
}
