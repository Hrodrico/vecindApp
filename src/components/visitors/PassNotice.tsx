import type { ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { PhoneIcon } from "@/components/ui/icons";
import { passName, passTitle, type passMismatch } from "@/lib/visitor-passes";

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
  /** Empresa que hace un trabajo en la casa; la persona es su encargado. */
  company?: string;
  /** Sin separadores; sin valor, no viene en vehículo (o no se sabe en cuál, si es una empresa). */
  plate?: string;
  /** Los demás vehículos de la empresa. */
  extraPlates?: string[];
  /** Todas, ej: "BBCC-12, DDFF-34". */
  plateLabel?: string;
  /** Ya entró alguien de la empresa hoy: puede venir otro de sus vehículos. */
  arrived?: boolean;
  /** El de la visita, si la vivienda lo escribió. */
  phone?: string;
  skipCall: boolean;
  /** Nombre corto de quien la autorizó. */
  authorizedBy?: string;
  /** Para llamar a quien la autorizó; sin celular, por citófono si el condominio lo usa. */
  callHref?: string;
  searchText: string;
};

type Props = {
  pass: ExpectedPass;
  mismatch: ReturnType<typeof passMismatch>;
  intercom?: boolean;
};

/**
 * Qué hace la caseta con una visita autorizada: confirmar el RUT de palabra y llamar a quien la autorizó, salvo que
 * haya pedido que no. Si algo no calza, se llama siempre.
 */
export function PassNotice({ pass, mismatch, intercom = false }: Props) {
  const name = passName(pass);
  const who = pass.authorizedBy ?? "La vivienda";
  if (mismatch === "unit")
    return (
      <Alert severity="warning" data-pass="unit">
        <span className="font-semibold">
          {passTitle(pass)} está en la lista de {pass.unitLabel}, no de esta vivienda.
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
    <p className="mt-1">
      Sin celular registrado: {intercom ? "llama por citófono" : "pide a la administración que lo agregue"}.
    </p>
  );
  if (pass.company) return <CompanyNotice pass={pass} mismatch={mismatch} who={who} call={call} />;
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

/** Una empresa: se llama siempre, y puede traer varios vehículos con otras personas al volante. */
function CompanyNotice({ pass, mismatch, who, call }: Props & { who: string; call: ReactNode }) {
  const inCharge = `${passName(pass)} (${pass.documentLabel})`;
  return mismatch ? (
    <Alert severity="warning" data-pass={mismatch}>
      <p className="font-semibold">
        {mismatch === "person"
          ? `No es el encargado: ${pass.company} viene a cargo de ${inCharge}.`
          : `Ese vehículo no está en la lista de ${pass.company} (${pass.plateLabel}).`}
      </p>
      <p className="mt-0.5">Llama a la casa y anota el nombre y el RUT de quien conduce.</p>
      {call}
    </Alert>
  ) : (
    <Alert severity="info" data-pass="company">
      <p className="font-semibold">
        {who} autorizó a {pass.company} para hoy.
      </p>
      <p className="mt-0.5">
        A cargo de {inCharge}. {pass.plateLabel ? `Patentes: ${pass.plateLabel}.` : "No anotó patentes."}
      </p>
      <p className="mt-0.5">
        Llama siempre a la casa, para que los reciban. Si conduce otra persona, anota su nombre y su RUT.
      </p>
      {call}
    </Alert>
  );
}
