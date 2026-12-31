"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { QrIcon } from "@/components/ui/icons";
import { moveFocusIfLost } from "@/components/ui/keep-focus";
import { PASSKEY_PANEL_ID, PasskeyQrPanel } from "./PasskeyQrPanel";
import type { FingerprintOption } from "./ShiftStartForm";

type Props = FingerprintOption & {
  conciergeId: string;
  name: string;
  /** "Ahora no": a dónde sigue. */
  skipHref: string;
};

/**
 * Registrar la huella del conserje de turno: el QR se pide recién al tocar el botón (vence en 2 minutos) y "Ahora no"
 * sigue sin registrarla, con el PIN de siempre.
 */
export function RegisterFingerprint({ conciergeId, name, skipHref, ...fingerprint }: Props) {
  const [started, setStarted] = useState(false);
  return (
    <div className="space-y-6">
      {started ? (
        <PasskeyQrPanel conciergeId={conciergeId} name={name} purpose="register" {...fingerprint} />
      ) : (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              moveFocusIfLost(() => document.getElementById(PASSKEY_PANEL_ID));
              setStarted(true);
            }}
            className={`${buttonClass("primary", "md")} w-full sm:w-auto`}
          >
            <QrIcon className="h-5 w-5" />
            Mostrar QR
          </button>
        </div>
      )}
      <p className="text-center text-base text-muted">Si la huella falla, usa tu PIN.</p>
      <div className="border-t border-border pt-6 text-center">
        <Link href={skipHref} className={`${buttonClass("secondary", "md")} w-full sm:w-auto`}>
          Ahora no
        </Link>
      </div>
    </div>
  );
}
