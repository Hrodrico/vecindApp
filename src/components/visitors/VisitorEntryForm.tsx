"use client";

import { Alert } from "@/components/ui/Alert";
import { ComboboxField } from "@/components/ui/ComboboxField";
import { ExpectedVisits } from "./ExpectedVisits";
import { IdScanner } from "./IdScanner";
import { PassNotice } from "./PassNotice";
import { useVisitorEntry } from "./useVisitorEntry";
import { VisitorEntryNotices } from "./VisitorEntryNotices";
import { VisitorKindFields } from "./VisitorKindFields";
import { VisitorPersonFields } from "./VisitorPersonFields";
import { VisitorVehicleFields } from "./VisitorVehicleFields";
import type { VisitorEntryFormProps } from "./visitor-entry-types";

export type * from "./visitor-entry-types";

/**
 * Registro de ingreso de una visita, para conserjería. Valida cada campo al salir de él (y de nuevo
 * al corregirlo) con el mismo esquema que el servidor; completa los datos de visitas frecuentes y,
 * si está encendido, el RUT desde el QR de la cédula. Los datos y las búsquedas están en `useVisitorEntry`.
 */
export function VisitorEntryForm(props: VisitorEntryFormProps) {
  const { units, kinds, parkingOptions, spots, maxPerUnit, idScan, phone = "optional", intercom, passes } = props;
  const entry = useVisitorEntry(props);
  const { submit, pending, values, errors, change, validate } = entry;
  const { pass, passError, mismatch, frequentHere, choosePass, onScan, onPass, knownName } = entry;

  const scanner = (idScan || passes) && (
    <IdScanner onScan={onScan} knownName={knownName} onPass={passes ? onPass : undefined} documents={idScan} />
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {/* * Con el QR de la visita, el escáner también llena la vivienda: va antes que todo. */}
      {passes && (
        <div className="space-y-3">
          {scanner}
          <ExpectedVisits passes={passes.expected} onChoose={choosePass} />
          {/* * Una visita frecuente de esta casa entra sin llamar: su aviso, abajo, basta. */}
          <div aria-live="polite" className="space-y-2 empty:hidden">
            {passError && <Alert severity="warning">{passError}</Alert>}
            {pass && !frequentHere && <PassNotice pass={pass} mismatch={mismatch} intercom={intercom} />}
          </div>
        </div>
      )}
      <ComboboxField
        id="visitor-unit"
        name="unitId"
        label="Vivienda a la que va"
        placeholder="Escribe el número, ej: 14"
        options={units}
        value={values.unitId}
        error={errors.unitId}
        clearLabel="Borrar la vivienda"
        emptyMessage="Ninguna vivienda coincide."
        onValueChange={(value) => change("unitId", value)}
        onBlur={(unitId) => validate("unitId", { ...values, unitId })}
      />

      <VisitorKindFields entry={entry} kinds={kinds} />
      <VisitorPersonFields entry={entry} phone={phone} scanner={!passes && scanner} />
      <VisitorVehicleFields entry={entry} parkingOptions={parkingOptions} spots={spots} />
      <VisitorEntryNotices entry={entry} maxPerUnit={maxPerUnit} />

      <button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Registrando…" : "Registrar ingreso"}
      </button>
    </form>
  );
}
