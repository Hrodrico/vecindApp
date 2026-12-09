"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Alert } from "@/components/ui/Alert";

type Props = {
  /** Pantalla del turno: ahí el aviso sobra. */
  href: string;
};

/**
 * Aviso a la caseta cuando nadie se identificó: lo que registre la cuenta de conserjería quedará sin el nombre
 * de quien lo hizo. No bloquea el trabajo (una visita no puede esperar).
 */
export function ShiftNotice({ href }: Props) {
  const pathname = usePathname();
  if (pathname === href) return null;
  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
      <Alert severity="warning">
        <p>
          <span className="font-semibold">Nadie se identificó en la caseta.</span> Lo que registres quedará sin
          identificar.{" "}
          <Link href={href} className="font-semibold underline underline-offset-2">
            Identificarme
          </Link>
        </p>
      </Alert>
    </div>
  );
}
