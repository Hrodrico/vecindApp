"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { FingerprintIcon } from "@/components/ui/icons";
import { PasskeyQrPanel } from "./PasskeyQrPanel";
import type { FingerprintOption } from "./ShiftStartForm";

type Props = FingerprintOption & {
  conciergeId: string;
  name: string;
  /** Ya tiene una: registrar otra la reemplaza (cambió de celular). */
  replaces: boolean;
  /** "Ahora no": a dónde sigue. */
  skipHref: string;
};

/**
 * Registrar la huella del conserje de turno: el QR se pide recién al tocar el botón (vence en 2 minutos) y "Ahora no"
 * sigue sin registrarla, con el PIN de siempre.
 */
export function RegisterFingerprint({ conciergeId, name, replaces, skipHref, ...fingerprint }: Props) {
  const [started, setStarted] = useState(false);
  return (
    <div className="space-y-6">
      {started ? (
        <PasskeyQrPanel conciergeId={conciergeId} name={name} purpose="register" {...fingerprint} />
      ) : (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setStarted(true)}
            className={`${buttonClass("primary", "md")} w-full sm:w-auto`}
          >
            <FingerprintIcon className="h-5 w-5" />
            {replaces ? "Registrar una huella nueva" : "Registrar mi huella"}
          </button>
        </div>
      )}
      <div className="border-t border-border pt-6 text-center">
        <Link href={skipHref} className={`${buttonClass("secondary", "md")} w-full sm:w-auto`}>
          Ahora no
        </Link>
      </div>
    </div>
  );
}
