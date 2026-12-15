"use client";

import { useState } from "react";
import { usePasskeyCeremony, usePasskeySupport, type FinishPasskey } from "@/components/security/usePasskeyCeremony";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { FieldError } from "@/components/ui/FormField";
import { CheckCircleIcon, FingerprintIcon } from "@/components/ui/icons";
import type { ChallengeResult } from "@/lib/webauthn";
import type { ConciergePasskeyPurpose } from "@/types/content";

type Props = {
  firstName: string;
  purpose: ConciergePasskeyPurpose;
  /** Server Action: las opciones con el desafío del QR. */
  start: () => Promise<ChallengeResult<PublicKeyCredentialCreationOptionsJSON | PublicKeyCredentialRequestOptionsJSON>>;
  /** Server Action: verifica la firma y registra la huella o abre el turno en la caseta. */
  finish: FinishPasskey;
};

/**
 * En el celular del conserje, al escanear el QR de la caseta: un botón que pide la huella o el Face ID. Al terminar,
 * la caseta sigue sola; aquí solo queda decirle que vuelva.
 */
export function FingerprintCeremony({ firstName, purpose, start, finish }: Props) {
  const supported = usePasskeySupport();
  const register = purpose === "register";
  const { run, pending, error } = usePasskeyCeremony(register ? "register" : "sign-in", start, finish);
  const [done, setDone] = useState(false);

  if (done)
    return (
      <div className="space-y-3" role="status">
        <CheckCircleIcon aria-hidden className="mx-auto h-14 w-14 text-primary" />
        <p className="text-xl font-semibold">{register ? "Huella registrada" : "Listo"}</p>
        <p className="text-muted">
          {register
            ? "La próxima vez te identificas con tu huella. Ya puedes volver a la caseta."
            : "Tu turno quedó iniciado en la caseta. Ya puedes cerrar esta página."}
        </p>
      </div>
    );

  return (
    <div className="w-full max-w-sm space-y-4">
      <p className="text-muted">
        {register
          ? `${firstName}, registra tu huella o Face ID en este celular para identificarte en la caseta.`
          : `${firstName}, pon tu huella o Face ID para empezar tu turno en la caseta.`}
      </p>
      {supported ? (
        <button
          type="button"
          disabled={pending}
          onClick={async () => {
            const result = await run();
            if (result.ok) setDone(true);
          }}
          className={`${buttonClass("primary", "md")} h-14 w-full`}
        >
          <FingerprintIcon className="h-7 w-7" />
          {pending ? "Esperando tu huella…" : register ? "Registrar mi huella" : "Poner mi huella"}
        </button>
      ) : (
        <Alert severity="warning">
          Este navegador no sabe usar la huella. Abre el enlace en Safari o Chrome, o usa tu PIN en la caseta.
        </Alert>
      )}
      {error && (
        <div role="alert">
          <FieldError>{error}</FieldError>
        </div>
      )}
    </div>
  );
}
