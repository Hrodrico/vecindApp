import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { PhoneIcon } from "@/components/ui/icons";
import type { passMismatch } from "@/lib/visitor-passes";

/** Una visita autorizada para hoy, como la ve la caseta. */
export type ExpectedPass = {
  id: string;
  unitId: string;
  unitLabel: string;
  firstName: string;
  lastName: string;
  /** RUT sin puntos y con guion, o `foreignId`. */
  rut?: string;
  foreignId?: string;
  /** "RUT 12.345.678-5" o "Documento AAB123456". */
  documentLabel: string;
  /** Sin separadores; sin valor, no viene en vehículo. */
  plate?: string;
  plateLabel?: string;
  /** El de la visita, si la vivienda lo escribió. */
  phone?: string;
  skipCall: boolean;
  /** Nombre corto de quien la autorizó. */
  authorizedBy?: string;
  /** Para llamar a quien la autorizó; sin celular, por citófono. */
  callHref?: string;
  searchText: string;
};

type Props = {
  pass: ExpectedPass;
  mismatch: ReturnType<typeof passMismatch>;
};

/**
 * Qué hace la caseta con una visita autorizada: confirmar el RUT de palabra y llamar a quien la autorizó, salvo que
 * haya pedido que no. Si algo no calza, se llama siempre.
 */
export function PassNotice({ pass, mismatch }: Props) {
  const name = `${pass.firstName} ${pass.lastName}`;
  const who = pass.authorizedBy ?? "La vivienda";
  if (mismatch === "unit")
    return (
      <Alert severity="warning" data-pass="unit">
        <span className="font-semibold">
          {name} está en la lista de {pass.unitLabel}, no de esta vivienda.
        </span>{" "}
        Revisa a qué casa va y llama antes de registrar el ingreso.
      </Alert>
    );

  const call = pass.callHref ? (
    <a href={pass.callHref} className={`${buttonClass("secondary", "sm")} mt-2 bg-background`}>
      <PhoneIcon aria-hidden className="h-4 w-4 shrink-0 text-primary" />
      Llamar a {pass.authorizedBy}
    </a>
  ) : (
    <p className="mt-1">Sin celular registrado: llama por citófono.</p>
  );
  if (mismatch)
    return (
      <Alert severity="warning" data-pass={mismatch}>
        <p className="font-semibold">
          {mismatch === "person"
            ? `No es la persona autorizada: ${pass.unitLabel} espera a ${name} (${pass.documentLabel}).`
            : pass.plateLabel
              ? `La patente no es la autorizada (${pass.plateLabel}).`
              : `La autorización de ${name} es sin vehículo.`}
        </p>
        <p className="mt-0.5">
          Llama a la casa antes de registrar el ingreso{pass.skipCall && ", aunque pidió que no"}.
        </p>
        {call}
      </Alert>
    );

  const confirm = `Pregúntale su ${pass.rut ? "RUT" : "documento"}: debe ser ${pass.documentLabel.replace(/^\S+ /, "")}.`;
  return pass.skipCall ? (
    <Alert severity="info" data-pass="skip-call">
      <p className="font-semibold">No llames a {pass.unitLabel}.</p>
      <p className="mt-0.5">
        {who} autorizó a {name} para hoy y pidió que no llamen. {confirm}
      </p>
    </Alert>
  ) : (
    <Alert severity="info" data-pass="call">
      <p className="font-semibold">
        {who} autorizó a {name} para hoy.
      </p>
      <p className="mt-0.5">{confirm} Luego llama y pregunta a quién espera.</p>
      {call}
    </Alert>
  );
}
