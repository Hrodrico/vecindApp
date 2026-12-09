"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { shiftEndingSoon } from "@/lib/concierges";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
import { BadgeIcon, ClockIcon, WarningTriangleIcon } from "@/components/ui/icons";

type Props = {
  href: string;
  /** Conserje de turno en este equipo; null si nadie se identificó. */
  name: string | null;
  /** Cuándo termina el turno (ISO) y la hora para mostrarla, ej: "08:00". */
  endsAt?: string;
  endsLabel?: string;
  /** Cómo llama el condominio al personal de la caseta (conserje o guardia). */
  term?: BoothTerm;
};

/**
 * Quién está de turno en la caseta, en el header de la cuenta de conserjería. Lleva a la pantalla del turno
 * (para cambiar de conserje o identificarse); sin nadie identificado, se ve como advertencia. Desde 5 minutos
 * antes del cambio de turno avisa a qué hora termina y, al llegar la hora, recarga para mostrar que se cerró.
 */
export function ShiftChip({ href, name, endsAt, endsLabel, term = DEFAULT_BOOTH_TERM }: Props) {
  const router = useRouter();
  const [soon, setSoon] = useState(false);

  useEffect(() => {
    if (!endsAt) return;
    const end = new Date(endsAt);
    const check = () => {
      const now = new Date();
      setSoon(shiftEndingSoon(now, end));
      if (now >= end) router.refresh();
    };
    check();
    const timer = setInterval(check, 15_000);
    return () => clearInterval(timer);
  }, [endsAt, router]);

  const firstName = name?.split(" ")[0];
  const ending = Boolean(name && soon && endsLabel);
  const change = boothText("Cambiar de conserje", term);
  const label = !name
    ? "Nadie se identificó en la caseta. Identificarme"
    : ending
      ? `De turno: ${name}. Tu turno termina a las ${endsLabel}. ${change}`
      : `De turno: ${name}. ${change}`;

  return (
    <Link
      href={href}
      aria-label={label}
      data-shift={!name ? "unidentified" : ending ? "ending" : "identified"}
      className={`flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg motion-reduce:transform-none ${
        ending ? "max-w-48" : "max-w-36"
      } ${name && !ending ? "border-border hover:border-accent hover:bg-accent/15" : "border-accent-text/60 bg-accent/30"}`}
    >
      {!name ? (
        <WarningTriangleIcon className="h-4 w-4 shrink-0 text-accent-text" />
      ) : ending ? (
        <ClockIcon className="h-4 w-4 shrink-0 text-accent-text" />
      ) : (
        <BadgeIcon className="h-4 w-4 shrink-0 text-primary" />
      )}
      <span className="truncate">
        {!name ? "Sin identificar" : ending ? `${firstName} · hasta ${endsLabel}` : firstName}
      </span>
    </Link>
  );
}
