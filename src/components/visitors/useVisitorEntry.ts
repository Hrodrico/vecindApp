"use client";

import { useActionState, useCallback, useRef, useState } from "react";
import { matchFrequentVisitors } from "@/lib/frequent-visitors";
import type { IdCardData } from "@/lib/id-card";
import { formatPlate, normalizePlate } from "@/lib/plate";
import { formatRut, normalizeForeignId, normalizeRut } from "@/lib/rut";
import { matchesSearch, normalizeSearch, searchWords } from "@/lib/search";
import { findVisitorPass, passMismatch, passPlates } from "@/lib/visitor-passes";
import { parseVisitorEntry, type FieldErrors, type VisitorField, type VisitorFormFields } from "@/lib/visitors";
import { moveFocusIfLost } from "@/components/ui/keep-focus";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import type { ExpectedPass } from "./PassNotice";
import type { KnownVisitor, PassQuery, VisitorEntryFormProps } from "./visitor-entry-types";

/** Visitas anteriores de la vivienda que se ofrecen al escribir un nombre. */
const MAX_SUGGESTIONS = 4;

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
  company: "",
});

/**
 * Lo que sabe y hace el registro de ingreso: los campos con su validación, las búsquedas (visita conocida, autorizada
 * o frecuente) y lo que se avisa antes de registrar. Las pantallas de cada bloque solo muestran lo que sale de aquí.
 */
export function useVisitorEntry({
  units,
  kinds,
  parkingOptions,
  spots,
  unitLoads,
  maxPerUnit,
  action,
  findAction,
  phone = "optional",
  frequentVisitors = [],
  passes,
  unitVisitorsAction,
}: VisitorEntryFormProps) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const initial = empty(kinds[0]?.value ?? "", parkingOptions[0]?.value ?? "");
  const [known, setKnown] = useState<string>();
  // * Autorización elegida (QR, lista, RUT o patente), por si lo que se escribe después no calza con ella.
  const [chosenPass, setChosenPass] = useState<ExpectedPass>();
  const [passError, setPassError] = useState<string>();
  const [unitVisitors, setUnitVisitors] = useState<{ unitId: string; items: KnownVisitor[] }>();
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
      setChosenPass(undefined);
      setPassError(undefined);
      setUnitVisitors(undefined);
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
        // * Con la empresa ya puesta (venía autorizada), sigue siendo un servicio aunque antes viniera de visita.
        kind: current.company ? current.kind : visitor.kind,
        company: current.company || (visitor.company ?? ""),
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
    [find, units, setKnown, setValues, setErrors],
  );

  /**
   * Completa el formulario con una visita autorizada. Elegida en la lista o por su QR, sus datos reemplazan lo
   * escrito; encontrada por su documento o patente, solo lo vacío: si la caseta ya anotó otra casa u otra patente,
   * el aviso debe decir que no calza.
   * * Una empresa puede venir en varios vehículos: si se la encuentra por la patente, no se sabe quién conduce.
   */
  const applyPass = useCallback(
    (pass: ExpectedPass, by: "choice" | "document" | "plate") => {
      const replace = by === "choice";
      const plates = passPlates(pass);
      setChosenPass(pass);
      setPassError(undefined);
      if (replace) setKnown(undefined);
      setValues((current) => {
        const keep = (written: string, value: string) => (replace ? value : written || value);
        // * Con varias patentes, la caseta mira cuál llegó; sin ninguna, la pregunta.
        const asksPlate = Boolean(pass.company) && plates.length !== 1;
        const plate = keep(current.plate, pass.plate && !asksPlate ? formatPlate(pass.plate) : "");
        const isDriver = by !== "plate" || (!current.rut && !(pass.company && (plates.length > 1 || pass.arrived)));
        const person = (written: string, value: string) => (isDriver ? keep(written, value) : written);
        const fillsPlate = replace || !current.plate;
        return {
          ...current,
          unitId: keep(current.unitId, pass.unitId),
          kind: pass.company ? "contractor" : isDriver ? "visit" : current.kind,
          company: pass.company ?? "",
          unidentified: "",
          description: "",
          firstName: person(current.firstName, pass.firstName),
          lastName: person(current.lastName, pass.lastName),
          rut: person(current.rut, pass.rut ? formatRut(pass.rut) : (pass.foreignId ?? "")),
          foreignDocument:
            !isDriver || (!replace && current.rut) ? current.foreignDocument : pass.foreignId ? "on" : "",
          phone: person(current.phone, pass.phone ?? ""),
          plate,
          foreignPlate: fillsPlate ? (pass.plate && !normalizePlate(pass.plate) ? "on" : "") : current.foreignPlate,
          // * Con vehículo, la caseta dice dónde queda; sin él, no hay patente que pedir.
          parking: asksPlate
            ? current.parking === "none"
              ? initial.parking
              : current.parking
            : !plate
              ? "none"
              : fillsPlate && current.parking === "none"
                ? initial.parking
                : current.parking,
        };
      });
      setErrors({});
    },
    [initial.parking, setChosenPass, setPassError, setKnown, setValues, setErrors],
  );
  const choosePass = (pass: ExpectedPass) => applyPass(pass, "choice");

  const findPassAction = passes?.findAction;
  const findPass = useCallback(
    async (query: PassQuery) => {
      if (!findPassAction) return;
      const byCode = "id" in query;
      const found = await findPassAction(query).catch(() => null);
      if (found?.ok) applyPass(found.pass, byCode ? "choice" : "plate" in query ? "plate" : "document");
      else if (byCode) {
        setChosenPass(undefined);
        setPassError(found?.message ?? "No se pudo revisar ese QR. Inténtalo de nuevo o escribe los datos.");
      }
    },
    [findPassAction, applyPass, setChosenPass, setPassError],
  );
  // * Estable (useCallback): el escáner reinicia la cámara si cambia.
  const onPass = useCallback((id: string) => void findPass({ id }), [findPass]);

  // * Estable (useCallback): el escáner reinicia la cámara si cambia.
  const onScan = useCallback(
    ({ rut, firstName, lastName, source, document: scanned }: IdCardData) => {
      // * Si el nombre viene de la MRZ (cédula antigua), no trae tildes ni ñ: por eso se pide revisarlo.
      setValues((current) => ({
        ...current,
        rut: formatRut(rut),
        foreignDocument: "",
        unidentified: "",
        description: "",
        firstName: firstName ?? current.firstName,
        lastName: lastName ?? current.lastName,
      }));
      setErrors((current) => ({
        ...current,
        rut: undefined,
        ...(firstName && { firstName: undefined }),
        ...(lastName && { lastName: undefined }),
      }));
      const from = scanned === "license" ? "la licencia" : "la cédula";
      setKnown(
        firstName
          ? source === "history"
            ? `Leímos el RUT de ${from} y el nombre de su último ingreso.`
            : `Leímos el RUT y el nombre de la cédula.${source === "mrz" ? " Revisa tildes y ñ." : ""}`
          : scanned === "license"
            ? "La licencia trae solo el RUT: escribe el nombre y los apellidos."
            : "De la cédula solo leímos el RUT: escribe el nombre y los apellidos.",
      );
      // * Sin nombre, el cursor queda donde hay que escribirlo (una visita conocida lo completa igual).
      if (!firstName) requestAnimationFrame(() => document.getElementById("visitor-first-name")?.focus());
      lookup({ rut });
      findPass({ rut });
    },
    [lookup, findPass, setKnown, setValues, setErrors],
  );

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
  const asksCompany = kinds.find((kind) => kind.value === values.kind)?.asksCompany === true;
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

  // * La autorización de quien está en el formulario o, si no hay, la elegida (para avisar que no calza).
  const visitor = {
    unitId: values.unitId,
    ...(rutValue ? (foreign ? { foreignId: rutValue } : { rut: rutValue }) : {}),
    plate: values.parking === "none" ? undefined : (plateValue ?? undefined),
  };
  const candidates = [...(chosenPass ? [chosenPass] : []), ...(passes?.expected ?? [])];
  const pass = unidentified || !passes ? undefined : (findVisitorPass(candidates, visitor) ?? chosenPass);
  const mismatch = pass ? passMismatch(pass, visitor) : null;

  /** "Pedro, el de la 14" o "los de Aires Sur": la caseta se acuerda de la casa y el nombre, no del RUT. */
  const typedName = searchWords(`${values.firstName} ${values.lastName} ${asksCompany ? values.company : ""}`);
  const suggestions =
    unitVisitors?.unitId === values.unitId && !values.rut && typedName.join("").length >= 2
      ? unitVisitors.items
          .filter((item) =>
            matchesSearch(normalizeSearch(`${item.firstName} ${item.lastName} ${item.company ?? ""}`), typedName),
          )
          .slice(0, MAX_SUGGESTIONS)
      : [];
  const loadUnitVisitors = async () => {
    const { unitId } = values;
    if (!unitVisitorsAction || !unitId || unitVisitors?.unitId === unitId) return;
    const items = await unitVisitorsAction(unitId).catch(() => []);
    setUnitVisitors({ unitId, items });
  };
  const applyKnown = (item: KnownVisitor) => {
    // * La lista desaparece al elegir: el foco va al RUT, que es lo que hay que confirmar.
    moveFocusIfLost(() => document.getElementById("visitor-rut"));
    setValues((current) => ({
      ...current,
      kind: item.kind,
      company: item.company ?? "",
      firstName: item.firstName,
      lastName: item.lastName,
      rut: item.rut,
      foreignDocument: item.foreignDocument ? "on" : "",
      phone: current.phone || item.phone,
      plate: current.plate || item.plate,
    }));
    setErrors((current) => ({ ...current, firstName: undefined, lastName: undefined, rut: undefined }));
    setKnown(`Visita conocida (último ingreso: ${item.lastVisit}). Confirma su RUT antes de registrarla.`);
  };

  /** Al salir del RUT o documento: le da formato y busca a la visita por él. */
  const leaveDocument = () => {
    validate("rut");
    if (foreign) {
      const foreignId = normalizeForeignId(values.rut);
      if (!foreignId) return;
      setValues((current) => ({ ...current, rut: foreignId }));
      suggestFrequentUnit({ foreignId });
      if (!values.firstName) lookup({ foreignId });
      if (chosenPass?.foreignId !== foreignId) findPass({ foreignId });
      return;
    }
    const rut = normalizeRut(values.rut);
    if (!rut) return;
    setValues((current) => ({ ...current, rut: formatRut(rut) }));
    suggestFrequentUnit({ rut });
    if (!values.firstName) lookup({ rut });
    if (chosenPass?.rut !== rut) findPass({ rut });
  };
  const changeDocument = (value: string) => {
    change("rut", value);
    // * Borrarlo es empezar con otra visita: la autorización anterior ya no viene al caso.
    // * Una empresa no: puede conducir otra persona.
    if (!value && !chosenPass?.company) setChosenPass(undefined);
  };
  /** Al salir de la patente: le da formato y busca a la visita por ella. */
  const leavePlate = () => {
    const plate = normalizePlate(values.plate, { foreign: Boolean(values.foreignPlate) });
    validate("plate");
    if (!plate) return;
    setValues((current) => ({ ...current, plate: formatPlate(plate) }));
    if (!values.firstName && !unidentified) lookup({ plate });
    if (!chosenPass && !unidentified) findPass({ plate });
  };
  /** Marca o desmarca que el documento o la patente es extranjero, y revisa lo ya escrito. */
  const toggleForeign = (flag: "foreignDocument" | "foreignPlate", checked: boolean) => {
    const field = flag === "foreignDocument" ? "rut" : "plate";
    const next = { ...values, [flag]: checked ? "on" : "" };
    setValues(next);
    if (values[field]) validate(field, next);
  };

  return {
    state,
    pending,
    submit: submitTo(formAction),
    values,
    errors,
    change,
    validate,
    foreign,
    allowsUnidentified,
    asksCompany,
    unidentified,
    unitLabel,
    labelOf,
    known,
    load,
    overLimit,
    frequentMatches,
    frequentHere,
    pass,
    passError,
    mismatch,
    choosePass,
    onScan,
    onPass,
    knownName,
    suggestions,
    loadUnitVisitors,
    applyKnown,
    changeDocument,
    leaveDocument,
    leavePlate,
    toggleForeign,
  };
}

export type VisitorEntry = ReturnType<typeof useVisitorEntry>;
