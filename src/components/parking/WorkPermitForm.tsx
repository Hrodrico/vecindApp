"use client";

import { dayLabel, localDate } from "@/lib/datetime";
import {
  isPermitSchedule,
  MAX_PERMIT_DESCRIPTION,
  parseWorkPermit,
  permitEndDays,
  permitRanges,
  permitScheduleLabels,
  permitSpots,
  type WorkPermitErrors,
  type WorkPermitField,
  type WorkPermitFields,
} from "@/lib/work-permits";
import type { ActionResult } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { ComboboxField } from "@/components/ui/ComboboxField";
import { FieldError, SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { PlateField } from "@/components/ui/PlateField";
import { useResultAction } from "@/components/ui/useNotifyResult";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import type { BusySlot, WorkPermitSchedule } from "@/types/content";
import type { ParkingSpot } from "@/types/site";
import { SpotPicker } from "./SpotPicker";

export type WorkPermitFormState = ActionResult & { fieldErrors?: WorkPermitErrors };

type Props = {
  /** Recibe los campos de `WorkPermitFields`. */
  action: (state: WorkPermitFormState, formData: FormData) => Promise<WorkPermitFormState>;
  /** La vivienda que lo registra o, si lo da la administración, las que puede elegir. */
  unit: { id: string } | { options: { value: string; label: string }[] };
  /** Los que puede elegir quien lo registra. */
  spots: ParkingSpot[];
  /** Horarios ocupados, sin decir de quién. */
  busy: BusySlot[];
  /** Días en que puede partir ("AAAA-MM-DD"); al menos uno. */
  startDays: string[];
  /** Patente ya registrada de la vivienda, ej: "BBCC-12". */
  defaultPlate?: string;
  /** Instante del render en el servidor (ISO): las opciones salen iguales en servidor y cliente. */
  now: string;
  locale: string;
  timeZone: string;
  submitLabel: string;
};

/** Parte con una semana: lo que dura una obra chica. */
const DEFAULT_LAST_DAY = 6;

/**
 * Permiso por obra: en qué consiste, los días (hasta 2 semanas), si es de día o también de noche, la patente y un
 * estacionamiento que esté libre todo ese tiempo.
 */
export function WorkPermitForm({
  action,
  unit,
  spots,
  busy,
  startDays,
  defaultPlate = "",
  now: nowIso,
  locale,
  timeZone,
  submitLabel,
}: Props) {
  // * La administración es quien autoriza la obra: solo a la vivienda se le pide declararlo.
  const needsAuthorization = "id" in unit;
  const now = new Date(nowIso);
  const today = localDate(now, timeZone);
  // * Al registrarlo, el formulario del vecino desaparece: el aviso sale al responder la acción.
  const [state, formAction, pending] = useResultAction(action, { status: "idle" } as WorkPermitFormState);
  const { values, setValues, errors, setErrors, validate, change, submitTo } = useValidatedFields<
    WorkPermitFields,
    WorkPermitField
  >(
    {
      unitId: "id" in unit ? unit.id : "",
      description: "",
      startsOn: startDays[0] ?? today,
      endsOn: permitEndDays(startDays[0] ?? today)[DEFAULT_LAST_DAY],
      schedule: "daytime",
      plate: defaultPlate,
      foreignPlate: "",
      spotId: "",
      authorized: "",
    },
    (next) => {
      const parsed = parseWorkPermit(next, { startDays, spots, busy, now, timeZone, needsAuthorization });
      return parsed.ok ? {} : parsed.fieldErrors;
    },
    state,
  );
  const foreign = values.foreignPlate === "on";
  const endDays = permitEndDays(values.startsOn);
  const schedule = isPermitSchedule(values.schedule) ? values.schedule : "daytime";
  const ranges = permitRanges({ startsOn: values.startsOn, endsOn: values.endsOn, schedule }, now, timeZone);
  const free = ranges.length ? permitSpots(spots, busy, ranges) : [];
  const day = (date: string) => dayLabel(date, today, locale);

  /** Otros días u horario pueden dejar sin efecto los errores de las fechas y del estacionamiento. */
  const changeTime = (next: Partial<WorkPermitFields>) => {
    setValues({ ...values, ...next });
    setErrors({ ...errors, startsOn: undefined, endsOn: undefined, spotId: undefined });
  };

  return (
    <form onSubmit={submitTo(formAction)} noValidate className="space-y-5">
      {needsAuthorization && (
        <div>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 font-semibold">
            <input
              type="checkbox"
              name="authorized"
              checked={values.authorized === "on"}
              onChange={(event) => change("authorized", event.target.checked ? "on" : "")}
              aria-invalid={Boolean(errors.authorized)}
              aria-describedby={errors.authorized ? "permit-authorized-error" : undefined}
              className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
            />
            <span>
              Declaro que la administración ya me autorizó por correo la obra y el uso de un estacionamiento de visitas,
              y que cumpliré estas normas.
              <span className="block text-sm font-normal text-muted">Queda registrado con tu nombre y la fecha.</span>
            </span>
          </label>
          {errors.authorized && <FieldError id="permit-authorized-error">{errors.authorized}</FieldError>}
        </div>
      )}
      {"options" in unit && (
        <ComboboxField
          id="permit-unit"
          name="unitId"
          label="Vivienda"
          options={unit.options}
          value={values.unitId}
          onValueChange={(value) => change("unitId", value)}
          error={errors.unitId}
          placeholder="Escribe el número"
          clearLabel="Borrar la vivienda"
          emptyMessage="No hay viviendas con ese número."
        />
      )}
      <TextField
        id="permit-description"
        name="description"
        label="En qué consiste la obra"
        placeholder="Ej: cambio de piso de la entrada"
        maxLength={MAX_PERMIT_DESCRIPTION}
        autoComplete="off"
        clearLabel="Borrar la obra"
        value={values.description}
        error={errors.description}
        onChange={(event) => change("description", event.target.value)}
        onBlur={() => validate("description")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="permit-starts"
          name="startsOn"
          label="Primer día"
          value={values.startsOn}
          error={errors.startsOn}
          onChange={(event) => {
            const startsOn = event.target.value;
            const days = permitEndDays(startsOn);
            changeTime({ startsOn, endsOn: days.includes(values.endsOn) ? values.endsOn : days[DEFAULT_LAST_DAY] });
          }}
        >
          {startDays.map((date) => (
            <option key={date} value={date}>
              {day(date)}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="permit-ends"
          name="endsOn"
          label="Último día"
          value={values.endsOn}
          error={errors.endsOn}
          onChange={(event) => changeTime({ endsOn: event.target.value })}
        >
          {endDays.map((date) => (
            <option key={date} value={date}>
              {day(date)}
            </option>
          ))}
        </SelectField>
      </div>
      <fieldset>
        <legend className="mb-1 block text-sm font-semibold">Horario</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(permitScheduleLabels) as WorkPermitSchedule[]).map((value) => (
            <label
              key={value}
              className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-control bg-background p-3 transition has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-primary"
            >
              <input
                type="radio"
                name="schedule"
                value={value}
                checked={schedule === value}
                onChange={() => changeTime({ schedule: value })}
                aria-label={permitScheduleLabels[value].label}
                aria-describedby={`permit-schedule-${value}`}
                className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
              />
              <span aria-hidden>
                <span className="block font-semibold">{permitScheduleLabels[value].label}</span>
                <span id={`permit-schedule-${value}`} className="block text-sm text-muted">
                  {permitScheduleLabels[value].hint}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:max-w-sm">
        <PlateField
          id="permit-plate"
          name="plate"
          label="Patente del vehículo"
          placeholder={foreign ? "AB123CD" : "BBCC-12"}
          value={values.plate}
          error={errors.plate}
          foreign={foreign}
          onValueChange={(value) => change("plate", value)}
          onBlur={() => validate("plate")}
        />
        <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="foreignPlate"
            checked={foreign}
            onChange={(event) => {
              const next = { ...values, foreignPlate: event.target.checked ? "on" : "" };
              setValues(next);
              if (next.plate) validate("plate", next);
            }}
            className="h-5 w-5 shrink-0 accent-primary"
          />
          Patente extranjera
        </label>
      </div>
      <SpotPicker
        detail={`(${free.length} libres todos esos días)`}
        spots={spots}
        freeIds={new Set(free.map((spot) => spot.id))}
        selected={values.spotId ? [values.spotId] : []}
        onToggle={(spotId) => change("spotId", spotId)}
        error={errors.spotId}
      />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : submitLabel}
      </button>
    </form>
  );
}
