import Link from "next/link";
import { BadgeIcon, WarningTriangleIcon } from "@/components/ui/icons";

type Props = {
  href: string;
  /** Conserje de turno en este equipo; null si nadie se identificó. */
  name: string | null;
};

/**
 * Quién está de turno en la caseta, en el header de la cuenta de conserjería. Lleva a la pantalla del turno
 * (para cambiar de conserje o identificarse); sin nadie identificado, se ve como advertencia.
 */
export function ShiftChip({ href, name }: Props) {
  const firstName = name?.split(" ")[0];
  return (
    <Link
      href={href}
      aria-label={name ? `De turno: ${name}. Cambiar de conserje` : "Nadie se identificó en la caseta. Identificarme"}
      data-shift={name ? "identified" : "unidentified"}
      className={`flex min-h-9 max-w-36 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg motion-reduce:transform-none ${
        name ? "border-border hover:border-accent hover:bg-accent/15" : "border-accent-text/60 bg-accent/30"
      }`}
    >
      {name ? (
        <BadgeIcon className="h-4 w-4 shrink-0 text-primary" />
      ) : (
        <WarningTriangleIcon className="h-4 w-4 shrink-0 text-accent-text" />
      )}
      <span className="truncate">{firstName ?? "Sin identificar"}</span>
    </Link>
  );
}
