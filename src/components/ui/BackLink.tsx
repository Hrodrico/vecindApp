import Link from "next/link";
import { ArrowLeftIcon } from "@/components/ui/icons";

type Props = {
  href: string;
  /** Destino tal como sigue a "Volver a": el nombre del menú ("Administración") o una frase ("la publicación"). */
  to: string;
};

/** * Único enlace para volver atrás en todo el sitio: misma flecha, mismo texto y área táctil de 44 px. */
export function BackLink({ href, to }: Props) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary">
      <ArrowLeftIcon className="h-4 w-4" />
      Volver a {to}
    </Link>
  );
}
