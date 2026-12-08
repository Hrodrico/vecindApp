"use client";

import { useActionState, useCallback, useRef, useState } from "react";
import { phoneInput } from "@/lib/contact";
import { nameInput } from "@/lib/form-schemas";
import { formatPlate, normalizePlate } from "@/lib/plate";
import { formatRut, normalizeForeignId, normalizeRut } from "@/lib/rut";
import type { IdCardData } from "@/lib/id-card";
import { matchFrequentVisitors, type FrequentMatchable } from "@/lib/frequent-visitors";
import {
  MAX_VISITOR_DESCRIPTION,
  parseVisitorEntry,
  type FieldErrors,
  type VisitorField,
  type VisitorFormFields,
  type VisitorPhoneMode,
} from "@/lib/visitors";
import { SelectField, TextField } from "@/components/ui/FormField";
import { RutField } from "@/components/ui/RutField";
import { PlateField } from "@/components/ui/PlateField";
import { ComboboxField } from "@/components/ui/ComboboxField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { WarningTriangleIcon } from "@/components/ui/icons";
import { IdScanner } from "./IdScanner";

type Option = { value: string; label: string };

/** Visita frecuente aprobada (libro de conserjería), para avisar que entra sin anunciarse. */
export type FrequentEntryOption = FrequentMatchable & {
  /** Ej: "Ana Pérez · Familiar". */
  label: string;
};

/** Estacionamiento de visitas y su estado ahora, para elegir uno disponible. */
export type SpotOption = {
  value: string;
  label: string;
  /** Viviendas con una reserva de este estacionamiento en curso o por empezar: la visita la puede usar. */
  reservedFor: string[];
  /** Si está ocupado ahora: hasta qué hora, ej: "18:00". */
  busyUntil?: string;
  /** Ocupado por una visita pasada de plazo (sigue ahí hasta que se registre su salida). */
  overstayed?: boolean;
};

export type VisitorFormState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: FieldErrors }
  /** `entryId`: el ingreso registrado; cambia en cada éxito y limpia el formulario. */
  | { status: "success"; message: string; entryId: string };

/** Datos de una visita que ya vino (por patente o RUT), para completar el formulario. */
export type KnownVisitor = {
  kind: string;
  /** Vivienda de su último ingreso: se sugiere (una visita frecuente suele ir a la misma). */
  unitId: string;
  firstName: string;
  lastName: string;
  /** RUT con puntos, o el documento si es extranjera (`foreignDocument`). */
  rut: string;
  foreignDocument: boolean;
  phone: string;
  plate: string;
  /** Ej: "Hoy, 10:15". */
  lastVisit: string;
};

type Props = {
  units: Option[];
  /**
   * `countsTowardLimit`: si su ocupación sin reserva cuenta para el límite de la vivienda.
   * `allowsUnidentified`: si se puede registrar sin nombre ni documento cuando hay apuro.
   */
  kinds: (Option & { hint: string; countsTowardLimit: boolean; allowsUnidentified: boolean })[];
  /** Dónde deja el vehículo. "visitor_spot" pide el estacionamiento; "none" no pide patente. */
  parkingOptions: Option[];
  spots: SpotOption[];
  /** Reservas vigentes de cada vivienda que cuentan para el límite (por id). */
  unitLoads: Record<string, number>;
  /** Límite de reservas vigentes por vivienda: pasado, se advierte pero la visita entra igual. */
  maxPerUnit: number;
  /** Escanear el QR de la cédula (sección encendida en Administración). */
  idScan: boolean;
  /** Server Action que recibe los campos del formulario. */
  action: (state: VisitorFormState, formData: FormData) => Promise<VisitorFormState>;
  /** Busca el último ingreso con esa patente, ese RUT o ese documento extranjero. */
  findAction: (query: { plate?: string; rut?: string; foreignId?: string }) => Promise<KnownVisitor | null>;
  /** Teléfono de la visita: no se pregunta, opcional u obligatorio (`config.visitors.phone`). */
  phone?: VisitorPhoneMode;
  /** Libro de visitas frecuentes (solo las aprobadas): avisa si quien llega entra sin anunciarse. */
  frequentVisitors?: FrequentEntryOption[];
};

const empty = (kind: string, parking: string): VisitorFormFields => ({
  unitId: "",
  kind,
  unidentified: "",
  description: "",
  firstName: "",
  lastName: "",
  rut: "",
  foreignDocument: "",
  phone: "",
  plate: "",
  foreignPlate: "",
  parking,
  spotId: "",
});

const optionCard =
  "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-border bg-background p-3 transition has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-primary";

/**
 * Registro de ingreso de una visita, para conserjería. Valida cada campo al salir de él (y de nuevo
 * al corregirlo) con el mismo esquema que el servidor; completa los datos de visitas frecuentes y,
 * si está encendido, el RUT desde el QR de la cédula.
 */
export function VisitorEntryForm({
  units,
  kinds,
  parkingOptions,
  spots,
  unitLoads,
  maxPerUnit,
  idScan,
  action,
  findAction,
  phone = "optional",
  frequentVisitors = [],
}: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const initial = empty(kinds[0]?.value ?? "", parkingOptions[0]?.value ?? "");
  const [known, setKnown] = useState<string>();
  const context = {
    unitIds: units.map((u) => u.value),
    spots: spots.map((s) => ({ id: s.value, label: s.label })),
    phone,
  };
  const check = (next: VisitorFormFields): FieldErrors => {
    const result = parseVisitorEntry(next, context);
    return result.ok ? {} : result.fieldErrors;
  };
  // * Búsquedas de visitas frecuentes ya hechas (ver `find`).
  const found = useRef(new Map<string, Promise<KnownVisitor | null>>());
  const { values, setValues, errors, setErrors, validate, change, submitTo } = useValidatedFields<
    VisitorFormFields,
    VisitorField
  >(initial, check, state, {
    onSuccess: () => {
      setKnown(undefined);
      // * El ingreso recién registrado pasa a ser el último de esa visita.
      found.current.clear();
    },
  });

  /**
   * Busca una visita frecuente una sola vez por patente, RUT o documento: el escáner la busca apenas lee el
   * RUT del QR y el formulario reutiliza esa respuesta al completar los datos.
   */
  const find = useCallback(
    (query: { plate?: string; rut?: string; foreignId?: string }) => {
      const key = JSON.stringify(query);
      let result = found.current.get(key);
      if (!result) {
        result = findAction(query).catch(() => {
          found.current.delete(key);
          return null;
        });
        found.current.set(key, result);
      }
      return result;
    },
    [findAction],
  );

  /** Para el escáner: el nombre de una visita que ya vino evita esperar la MRZ de la cédula antigua. */
  const knownName = useCallback(
    async (rut: string) => {
      const visitor = await find({ rut });
      return visitor?.firstName && visitor.lastName
        ? { firstName: visitor.firstName, lastName: visitor.lastName }
        : null;
    },
    [find],
  );

  /** Visita frecuente: completa lo que esté vacío con su último ingreso, también la vivienda a la que fue. */
  const lookup = useCallback(
    async (query: { plate?: string; rut?: string; foreignId?: string }) => {
      const visitor = await find(query);
      if (!visitor) return;
      const unit = units.find((option) => option.value === visitor.unitId);
      setValues((current) => ({
        ...current,
        unitId: current.unitId || (unit?.value ?? ""),
        kind: visitor.kind,
        firstName: current.firstName || visitor.firstName,
        lastName: current.lastName || visitor.lastName,
        rut: current.rut || visitor.rut,
        foreignDocument: current.rut ? current.foreignDocument : visitor.foreignDocument ? "on" : "",
        phone: current.phone || visitor.phone,
        plate: current.plate || visitor.plate,
      }));
      setErrors((current) => ({
        ...current,
        firstName: undefined,
        lastName: undefined,
        rut: undefined,
        ...(unit && { unitId: undefined }),
      }));
      const last = unit ? `${visitor.lastVisit}, ${unit.label}` : visitor.lastVisit;
      setKnown(`Visita conocida (último ingreso: ${last}): completamos sus datos. Revísalos.`);
    },
    [find, units, setValues, setErrors],
  );

  // * Estable (useCallback): el escáner reinicia la cámara si cambia.
  const onScan = useCallback(
    ({ rut, firstName, lastName, source }: IdCardData) => {
      // * Si el nombre viene de la MRZ (cédula antigua), no trae tildes ni ñ: por eso se pide revisarlo.
      setValues((current) => ({
        ...current,
        rut: formatRut(rut),
        firstName: firstName ?? current.firstName,
        lastName: lastName ?? current.lastName,
      }));
      setErrors((current) => ({
        ...current,
        rut: undefined,
        ...(firstName && { firstName: undefined }),
        ...(lastName && { lastName: undefined }),
      }));
      setKnown(
        firstName
          ? source === "history"
            ? "Leímos el RUT de la cédula y el nombre de su último ingreso."
            : `Leímos el RUT y el nombre de la cédula.${source === "mrz" ? " Revisa tildes y ñ." : ""}`
          : "De la cédula solo leímos el RUT: escribe el nombre y los apellidos.",
      );
      // * Sin nombre, el cursor queda donde hay que escribirlo (una visita conocida lo completa igual).
      if (!firstName) requestAnimationFrame(() => document.getElementById("visitor-first-name")?.focus());
      lookup({ rut });
    },
    [lookup, setValues, setErrors],
  );

  const submit = submitTo(formAction);

  const spotLabel = (spot: SpotOption) => {
    if (values.unitId && spot.reservedFor.includes(values.unitId)) return `${spot.label} · reservado por esta vivienda`;
    if (spot.overstayed) return `${spot.label} · ocupado (plazo vencido)`;
    if (spot.busyUntil) return `${spot.label} · ocupado hasta ${spot.busyUntil}`;
    return `${spot.label} · libre`;
  };

  /**
   * * La vivienda ya llegó al límite de reservas vigentes: la visita entra igual, pero conserjería lo
   * * sabe antes de registrar (que una o dos viviendas no ocupen todos los estacionamientos).
   */
  const load = unitLoads[values.unitId] ?? 0;
  const usesOwnReservation = spots.some(
    (spot) => spot.value === values.spotId && spot.reservedFor.includes(values.unitId),
  );
  const overLimit =
    values.parking === "visitor_spot" &&
    Boolean(values.unitId) &&
    kinds.find((kind) => kind.value === values.kind)?.countsTowardLimit === true &&
    !usesOwnReservation &&
    load >= maxPerUnit;
  const unitLabel = units.find((unit) => unit.value === values.unitId)?.label;
  const foreign = values.foreignDocument === "on";
  const allowsUnidentified = kinds.find((kind) => kind.value === values.kind)?.allowsUnidentified === true;
  const unidentified = allowsUnidentified && values.unidentified === "on";

  /**
   * * Visita frecuente: por su documento (o, sin documento, por una patente aprobada). De esta vivienda,
   * * entra sin anunciarse; de otra, conserjería sabe a cuál suele ir.
   */
  const rutValue = foreign ? normalizeForeignId(values.rut) : normalizeRut(values.rut);
  const plateValue = values.plate ? normalizePlate(values.plate, { foreign: values.foreignPlate === "on" }) : null;
  const frequentMatches = unidentified
    ? []
    : matchFrequentVisitors(frequentVisitors, {
        ...(rutValue ? (foreign ? { foreignId: rutValue } : { rut: rutValue }) : {}),
        plate: plateValue ?? undefined,
      });
  const frequentHere = frequentMatches.find((visitor) => visitor.unitId === values.unitId);
  const labelOf = (unitId: string) => units.find((unit) => unit.value === unitId)?.label ?? unitId;
  /** Sin vivienda elegida, la de su visita frecuente si es una sola. */
  const suggestFrequentUnit = (query: { rut?: string; foreignId?: string; plate?: string }) => {
    const unitIds = new Set(matchFrequentVisitors(frequentVisitors, query).map((visitor) => visitor.unitId));
    if (unitIds.size !== 1) return;
    const [unitId] = unitIds;
    setValues((current) => (current.unitId ? current : { ...current, unitId }));
    setErrors((current) => ({ ...current, unitId: undefined }));
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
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

      <fieldset>
        <legend className="mb-1 block text-sm font-semibold">Tipo</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {kinds.map((kind) => (
            <label key={kind.value} className={optionCard}>
              <input
                type="radio"
                name="kind"
                value={kind.value}
                checked={values.kind === kind.value}
                onChange={() => change("kind", kind.value)}
                aria-label={kind.label}
                aria-describedby={`visitor-kind-${kind.value}`}
                className="h-5 w-5 shrink-0 accent-primary"
              />
              <span aria-hidden>
                <span className="block font-semibold">{kind.label}</span>
                <span id={`visitor-kind-${kind.value}`} className="block text-sm text-muted">
                  {kind.hint}
                </span>
              </span>
            </label>
          ))}
        </div>
        {allowsUnidentified && (
          <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="unidentified"
              checked={values.unidentified === "on"}
              onChange={(e) => change("unidentified", e.target.checked ? "on" : "")}
              aria-describedby={unidentified ? "visitor-unidentified-warning" : undefined}
              className="h-5 w-5 accent-primary"
            />
            Registrar sin identificar (hay apuro)
          </label>
        )}
      </fieldset>

      {unidentified && (
        // * Advertencia, no error: amarillo del tema (acento) con su borde más oscuro, para que no pase desapercibida.
        <p
          id="visitor-unidentified-warning"
          className="flex items-start gap-3 rounded-xl border-2 border-accent-text/60 bg-accent/30 p-3 text-sm font-semibold"
        >
          <WarningTriangleIcon className="mt-px h-5 w-5 shrink-0 text-accent-text" />
          <span>
            Este ingreso quedará sin nombre ni documento. Si después hay un problema, no se podrá saber quién entró.
            Úsalo solo si hay apuro.
          </span>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {unidentified ? (
          <TextField
            id="visitor-description"
            name="description"
            label={
              <>
                Cómo reconocerlo{" "}
                {values.parking !== "none" && <span className="font-normal text-muted">(opcional)</span>}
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
            <TextField
              id="visitor-first-name"
              name="firstName"
              label="Nombre"
              autoComplete="off"
              maxLength={60}
              value={values.firstName}
              error={errors.firstName}
              clearLabel="Borrar el nombre"
              onChange={(e) => change("firstName", nameInput(e.target.value))}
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
                onValueChange={(value) => change("rut", value)}
                onBlur={() => {
                  validate("rut");
                  if (foreign) {
                    const foreignId = normalizeForeignId(values.rut);
                    if (!foreignId) return;
                    setValues((current) => ({ ...current, rut: foreignId }));
                    suggestFrequentUnit({ foreignId });
                    if (!values.firstName) lookup({ foreignId });
                    return;
                  }
                  const rut = normalizeRut(values.rut);
                  if (!rut) return;
                  setValues((current) => ({ ...current, rut: formatRut(rut) }));
                  suggestFrequentUnit({ rut });
                  if (!values.firstName) lookup({ rut });
                }}
              />
              <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="foreignDocument"
                  checked={foreign}
                  onChange={(e) => {
                    const next = { ...values, foreignDocument: e.target.checked ? "on" : "" };
                    setValues(next);
                    if (values.rut) validate("rut", next);
                  }}
                  className="h-5 w-5 accent-primary"
                />
                Es extranjero (sin RUT chileno)
              </label>
              {idScan && !foreign && (
                <div className="mt-2">
                  <IdScanner onScan={onScan} knownName={knownName} />
                </div>
              )}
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

      <fieldset>
        <legend className="mb-1 block text-sm font-semibold">Dónde deja el vehículo</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {parkingOptions.map((option) => (
            <label key={option.value} className={optionCard}>
              <input
                type="radio"
                name="parking"
                value={option.value}
                checked={values.parking === option.value}
                onChange={() => change("parking", option.value)}
                className="h-5 w-5 shrink-0 accent-primary"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      {values.parking !== "none" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <PlateField
              id="visitor-plate"
              name="plate"
              label="Patente"
              placeholder={values.foreignPlate ? "AB123CD" : "AAAA-00"}
              hint={
                values.foreignPlate
                  ? "Patente extranjera: 4 a 8 letras y números."
                  : "Autos: AAAA-00 o AA-0000. Motos: AAA-00 o AA-000."
              }
              value={values.plate}
              error={errors.plate}
              foreign={values.foreignPlate === "on"}
              onValueChange={(value) => change("plate", value)}
              onBlur={() => {
                const plate = normalizePlate(values.plate, { foreign: Boolean(values.foreignPlate) });
                validate("plate");
                if (!plate) return;
                setValues((current) => ({ ...current, plate: formatPlate(plate) }));
                if (!values.firstName && !unidentified) lookup({ plate });
              }}
            />
            <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="foreignPlate"
                checked={values.foreignPlate === "on"}
                onChange={(e) => {
                  const next = { ...values, foreignPlate: e.target.checked ? "on" : "" };
                  setValues(next);
                  if (values.plate) validate("plate", next);
                }}
                className="h-5 w-5 accent-primary"
              />
              Patente extranjera
            </label>
          </div>
          {values.parking === "visitor_spot" && (
            <SelectField
              id="visitor-spot"
              name="spotId"
              label="Estacionamiento que ocupa"
              hint="Sin reserva de la vivienda, queda ocupado hasta su salida (como máximo, lo que dura una reserva)."
              value={values.spotId}
              error={errors.spotId}
              onChange={(e) => change("spotId", e.target.value)}
              onBlur={() => validate("spotId")}
            >
              <option value="" disabled>
                Elige el estacionamiento
              </option>
              {spots.map((spot) => {
                const blocked =
                  (Boolean(spot.busyUntil) || Boolean(spot.overstayed)) &&
                  !(values.unitId && spot.reservedFor.includes(values.unitId));
                return (
                  <option key={spot.value} value={spot.value} disabled={blocked}>
                    {spotLabel(spot)}
                  </option>
                );
              })}
            </SelectField>
          )}
        </div>
      )}

      <div aria-live="polite" className="min-h-6 space-y-1">
        {overLimit && (
          <p className="rounded-xl border border-border bg-background p-3 text-sm font-semibold text-accent-text">
            {unitLabel} ya tiene {load} reservas de estacionamiento vigentes (máximo {maxPerUnit}). La visita entra
            igual y sería la {load + 1}.ª: avisa a la vivienda.
          </p>
        )}
        {frequentHere ? (
          <p data-frequent="here" className="rounded-xl border border-primary bg-background p-3 text-sm font-semibold">
            Visita frecuente de {labelOf(frequentHere.unitId)} ({frequentHere.label}): entra sin anunciarse.
          </p>
        ) : (
          frequentMatches.length > 0 && (
            <p
              data-frequent="other"
              className="rounded-xl border border-border bg-background p-3 text-sm font-semibold"
            >
              Es visita frecuente de{" "}
              {[...new Set(frequentMatches.map((visitor) => labelOf(visitor.unitId)))].join(", ")}
              {values.unitId ? ", no de esta vivienda: anúnciala." : "."}
            </p>
          )
        )}
        {known && <p className="text-sm font-semibold text-accent-text">{known}</p>}
        <FormMessage state={state} />
      </div>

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
