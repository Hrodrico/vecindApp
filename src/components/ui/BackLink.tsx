import Link from "next/link";
import { ArrowLeftIcon } from "@/components/ui/icons";

type Props = {
  href: string;
  /** Destino tal como sigue a "Volver a": el nombre del menú ("Administración") o una frase ("la publicación", "el muro"). */
  to: string;
};

/** * Único enlace para volver atrás en todo el sitio: misma flecha, mismo texto y área táctil de 44 px. */
export function BackLink({ href, to }: Props) {
  // * "a" + "el" se escribe "al": "Volver al muro".
  const target = to.startsWith("el ") ? `al ${to.slice(3)}` : `a ${to}`;
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary">
      <ArrowLeftIcon className="h-4 w-4" />
      Volver {target}
    </Link>
  );
}
