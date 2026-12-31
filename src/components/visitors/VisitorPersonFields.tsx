import type { ReactNode } from "react";
import { phoneInput } from "@/lib/contact";
import { nameInput } from "@/lib/form-schemas";
import { MAX_VISITOR_DESCRIPTION, type VisitorPhoneMode } from "@/lib/visitors";
import { buttonClass } from "@/components/ui/button-styles";
import { TextField } from "@/components/ui/FormField";
import { RutField } from "@/components/ui/RutField";
import type { VisitorEntry } from "./useVisitorEntry";

type Props = {
  entry: VisitorEntry;
  phone: VisitorPhoneMode;
  /** El escáner, si no va arriba de todo (con las visitas autorizadas encendidas). */
  scanner?: ReactNode;
};

/** Quién es: nombre, documento y teléfono o, sin identificar, cómo reconocerlo. */
export function VisitorPersonFields({ entry, phone, scanner }: Props) {
  const {
    values,
    errors,
    change,
    validate,
    unidentified,
    foreign,
    asksCompany,
    loadUnitVisitors,
    changeDocument,
    leaveDocument,
    toggleForeign,
  } = entry;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {unidentified ? (
        <TextField
          id="visitor-description"
          name="description"
          label={
            <>
              Cómo reconocerlo {values.parking !== "none" && <span className="font-normal text-muted">(opcional)</span>}
            </>
          }
          autoComplete="off"
          maxLength={MAX_VISITOR_DESCRIPTION}
          placeholder="Rappi, bicicleta roja"
          hint={
            values.parking === "none"
              ? "Sin vehículo no hay patente: describe la empresa, la ropa o en qué viene."
              : "La patente basta; agrega la empresa si la sabes."
          }
          value={values.description}
          error={errors.description}
          onChange={(e) => change("description", e.target.value)}
          onBlur={() => validate("description")}
        />
      ) : (
        <>
          {/* * El escáner va antes de los campos que llena (nombre, apellido y RUT): es lo más rápido. */}
          {!foreign && scanner && <div className="sm:col-span-2">{scanner}</div>}
          {asksCompany && (
            <div className="sm:col-span-2">
              <TextField
                id="visitor-company"
                name="company"
                label={
                  <>
                    Empresa <span className="font-normal text-muted">(opcional)</span>
                  </>
                }
                autoComplete="off"
                maxLength={60}
                placeholder="Aires Sur"
                clearLabel="Borrar la empresa"
                value={values.company}
                error={errors.company}
                onChange={(e) => {
                  change("company", e.target.value);
                  loadUnitVisitors();
                }}
                onBlur={() => validate("company")}
              />
            </div>
          )}
          <TextField
            id="visitor-first-name"
            name="firstName"
            label="Nombre"
            autoComplete="off"
            maxLength={60}
            value={values.firstName}
            error={errors.firstName}
            clearLabel="Borrar el nombre"
            onChange={(e) => {
              change("firstName", nameInput(e.target.value));
              loadUnitVisitors();
            }}
            onBlur={() => validate("firstName")}
          />
          <TextField
            id="visitor-last-name"
            name="lastName"
            label="Apellido"
            autoComplete="off"
            maxLength={60}
            value={values.lastName}
            error={errors.lastName}
            clearLabel="Borrar el apellido"
            onChange={(e) => change("lastName", nameInput(e.target.value))}
            onBlur={() => validate("lastName")}
          />
          <KnownVisitorSuggestions entry={entry} />
          <div>
            {/* * Un mismo campo: RUT o, si es extranjera sin RUT chileno, su pasaporte o documento. */}
            <RutField
              id="visitor-rut"
              name="rut"
              label={foreign ? "Pasaporte o documento" : "RUT"}
              autoComplete="off"
              placeholder={foreign ? "AAB123456" : "12.345.678-5"}
              hint={
                foreign
                  ? "El número de su pasaporte o documento de identidad."
                  : "Con o sin puntos; se revisa el dígito verificador."
              }
              value={values.rut}
              error={errors.rut}
              foreign={foreign}
              onValueChange={changeDocument}
              onBlur={leaveDocument}
            />
            <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="foreignDocument"
                checked={foreign}
                onChange={(e) => toggleForeign("foreignDocument", e.target.checked)}
                className="h-5 w-5 accent-primary"
              />
              Es extranjero (sin RUT chileno)
            </label>
          </div>
        </>
      )}
      {phone !== "hidden" && (
        <TextField
          id="visitor-phone"
          name="phone"
          type="tel"
          label={<>Teléfono {phone === "optional" && <span className="font-normal text-muted">(opcional)</span>}</>}
          autoComplete="off"
          inputMode="tel"
          placeholder="9 1234 5678"
          hint="Si es extranjero, con + y el código de su país."
          clearLabel="Borrar el teléfono"
          value={values.phone}
          error={errors.phone}
          onChange={(e) => change("phone", phoneInput(e.target.value))}
          onBlur={() => validate("phone")}
        />
      )}
    </div>
  );
}

/** "Ya vinieron a la casa 14": las visitas anteriores que calzan con el nombre que se está escribiendo. */
function KnownVisitorSuggestions({ entry }: { entry: VisitorEntry }) {
  const { suggestions, unitLabel, applyKnown } = entry;
  if (suggestions.length === 0) return null;
  return (
    <div className="sm:col-span-2">
      <p id="visitor-suggestions" className="mb-1 text-sm text-muted">
        Ya vinieron a {unitLabel}:
      </p>
      <ul aria-labelledby="visitor-suggestions" className="flex flex-wrap gap-2">
        {suggestions.map((item) => (
          <li key={item.rut}>
            <button
              type="button"
              onClick={() => applyKnown(item)}
              className={`${buttonClass("secondary", "sm")} bg-background`}
            >
              {[`${item.firstName} ${item.lastName}`, item.company, item.plate].filter(Boolean).join(" · ")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
