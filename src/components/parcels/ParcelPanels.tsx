"use client";

import { useActionState, useState } from "react";
import {
  AUTHORIZED_PICKUP,
  closeOptionKeys,
  closeOptions,
  closeReasonLabels,
  MAX_ADMIN_ALERT_DAYS,
  MAX_PARCEL_NOTE,
  MAX_REMINDER_DAYS,
  parseAuthorization,
  parseRecipient,
  type AuthorizationFields,
  type ParcelCloseOption,
  type ParcelFormFields,
  type ParcelSettings,
} from "@/lib/parcels";
import { MAX_NAME, nameInput } from "@/lib/form-schemas";
import type { ActionResult, ResultAction } from "@/components/ui/action-result";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { SelectField, TextareaField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { RutField } from "@/components/ui/RutField";
import { useResultAction } from "@/components/ui/useNotifyResult";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { RecipientFields } from "./RecipientFields";
import type { Option, ParcelItem, ParcelPersonOption } from "./types";

const idle = { status: "idle" } as const;
const full = "w-full sm:w-auto";

/** Quién la retira: alguien de la casa o la persona autorizada. Solo se anota el nombre. */
export function DeliverForm({ item, action }: { item: ParcelItem; action: ResultAction }) {
  const pickups = item.staff?.pickups ?? [];
  const [state, formAction, pending] = useResultAction<ActionResult>(action, idle);
  const [chosen, setChosen] = useState("");
  const option = pickups.find((pickup) => pickup.value === chosen);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={item.id} />
      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold">¿Quién la retira?</legend>
        {pickups.map((pickup) => (
          <label
            key={pickup.value}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-control bg-background px-4 py-2 transition-colors has-checked:border-primary has-checked:bg-primary/8 has-focus-visible:outline-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name="pickup"
              value={pickup.value}
              required
              checked={chosen === pickup.value}
              onChange={() => setChosen(pickup.value)}
              className="h-5 w-5 shrink-0 accent-primary"
            />
            <span>
              <span className="block font-semibold">{pickup.label}</span>
              {pickup.hint && <span className="block text-sm text-muted">{pickup.hint}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      {option && !option.recipient && (
        <Alert severity="info" role="status">
          <p className="font-semibold">Es para {item.recipientName}</p>
          <p className="mt-0.5">
            {option.value === AUTHORIZED_PICKUP
              ? "Revisa su documento antes de entregarla. "
              : "Entrégala solo si corresponde. "}
            Le llega un aviso de quién la retiró.
          </p>
        </Alert>
      )}
      <FormMessage state={state} />
      <button type="submit" disabled={pending || !option} className={`${buttonClass("primary")} ${full}`}>
        {pending ? "Guardando…" : "Confirmar entrega"}
      </button>
    </form>
  );
}

type RecipientValues = Pick<ParcelFormFields, "unitId" | "recipient" | "recipientName">;

/** Casa o destinatario equivocados. Con los mismos datos confirma que estaba bien (ej: "No es mío" por error). */
export function CorrectForm({
  item,
  units,
  people,
  intercom,
  action,
}: {
  item: ParcelItem;
  units: Option[];
  people: ParcelPersonOption[];
  intercom?: boolean;
  action: ResultAction;
}) {
  const [state, formAction, pending] = useResultAction<ActionResult>(action, idle);
  const { values, setValues, errors, validate, submitTo } = useValidatedFields<RecipientValues, keyof RecipientValues>(
    // * La de un hogar anterior parte sin destinatario: con los mismos datos seguiría sin poder retirarse.
    item.previousHousehold && !item.notMine
      ? { unitId: item.staff?.fields.unitId ?? "", recipient: "", recipientName: "" }
      : (item.staff?.fields ?? { unitId: "", recipient: "", recipientName: "" }),
    (next) => {
      const parsed = parseRecipient(next, { unitIds: units.map((unit) => unit.value), people });
      return parsed.ok ? {} : parsed.fieldErrors;
    },
    idle,
  );
  return (
    <form onSubmit={submitTo(formAction, { id: item.id })} noValidate className="space-y-4">
      <p className="text-sm text-muted">
        {item.previousHousehold && !item.notMine
          ? "Elige a la persona de la casa que la espera: le llega su aviso y la puede retirar."
          : item.notMine
            ? "Revisa la etiqueta. Si el nombre está bien, guarda sin cambiar nada."
            : "A quien no era se le avisa que no es suya, y al correcto le llega su aviso."}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <RecipientFields
          idPrefix={`correct-${item.id}`}
          units={units}
          people={people}
          intercom={intercom}
          values={values}
          errors={errors}
          onChange={(next) => {
            const merged = { ...values, ...next };
            setValues(merged);
            for (const name of Object.keys(next) as (keyof RecipientValues)[]) if (errors[name]) validate(name, merged);
          }}
          onValidate={(name, next) => validate(name, { ...values, ...next })}
        />
      </div>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} ${full}`}>
        {pending ? "Guardando…" : "Guardar destinatario"}
      </button>
    </form>
  );
}

/** Cerrar sin entregar, con su motivo; la observación viene escrita según el motivo y se puede cambiar. */
export function CloseForm({ item, action }: { item: ParcelItem; action: ResultAction }) {
  const [state, formAction, pending] = useResultAction<ActionResult>(action, idle);
  const [reason, setReason] = useState<ParcelCloseOption | "">("");
  const [note, setNote] = useState("");
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={item.id} />
      <Alert severity="warning">
        <p className="font-semibold">Deja de estar por entregar</p>
        <p className="mt-0.5">
          {item.notMine || item.previousHousehold
            ? "No se avisa a nadie de la casa. La app tampoco le avisa a la empresa de despacho."
            : `${item.recipientName} recibe un aviso con la observación. La app no le avisa a la empresa de despacho.`}
        </p>
      </Alert>
      <SelectField
        id={`close-reason-${item.id}`}
        name="reason"
        label="Motivo"
        required
        value={reason}
        onChange={(event) => {
          const next = event.target.value as ParcelCloseOption;
          setReason(next);
          setNote(closeOptions[next].note);
        }}
      >
        <option value="" disabled>
          Elige el motivo
        </option>
        {closeOptionKeys.map((key) => (
          <option key={key} value={key}>
            {closeReasonLabels[key]}
          </option>
        ))}
      </SelectField>
      <TextareaField
        id={`close-note-${item.id}`}
        name="note"
        label="Observación"
        hint={reason === "other" ? "Explica por qué se cierra." : undefined}
        required={reason === "other"}
        rows={3}
        maxLength={MAX_PARCEL_NOTE}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("danger")} ${full}`}>
        {pending ? "Guardando…" : "Cerrar sin entregar"}
      </button>
    </form>
  );
}

/** Aclaración a una entrega ya hecha: el registro no se rehace. */
export function DeliveryNoteForm({ item, action }: { item: ParcelItem; action: ResultAction }) {
  const [state, formAction, pending] = useResultAction<ActionResult>(action, idle);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={item.id} />
      <TextareaField
        id={`delivery-note-${item.id}`}
        name="note"
        label="Nota de la entrega"
        hint="Ej: Se entregó por error a otra casa y se recuperó."
        rows={2}
        maxLength={MAX_PARCEL_NOTE}
        defaultValue={item.note ?? ""}
      />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} ${full}`}>
        Guardar nota
      </button>
    </form>
  );
}

type AuthorizeState = ActionResult & { fieldErrors?: Partial<Record<keyof AuthorizationFields, string>> };
export type AuthorizeAction = (state: AuthorizeState, formData: FormData) => Promise<AuthorizeState>;

const emptyAuthorization: AuthorizationFields = { firstName: "", lastName: "", rut: "", foreignDocument: "" };

/** El destinatario autoriza a alguien de fuera de la casa, solo para esta encomienda. */
export function AuthorizeForm({ item, action, hint }: { item: ParcelItem; action: AuthorizeAction; hint: string }) {
  const [state, formAction, pending] = useResultAction<AuthorizeState>(action, idle);
  const { values, errors, validate, change, submitTo } = useValidatedFields<
    AuthorizationFields,
    keyof AuthorizationFields
  >(
    emptyAuthorization,
    (next) => {
      const parsed = parseAuthorization(next);
      return parsed.ok ? {} : parsed.fieldErrors;
    },
    state,
  );
  const foreign = values.foreignDocument === "on";
  return (
    <form onSubmit={submitTo(formAction, { id: item.id })} noValidate className="space-y-4">
      <p className="text-sm text-muted">{hint}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(
          [
            ["firstName", "Nombre"],
            ["lastName", "Apellido"],
          ] as const
        ).map(([name, label]) => (
          <TextField
            key={name}
            id={`authorize-${name}-${item.id}`}
            name={name}
            label={label}
            autoComplete="off"
            maxLength={MAX_NAME}
            value={values[name]}
            error={errors[name]}
            onChange={(event) => change(name, nameInput(event.target.value))}
            onBlur={() => validate(name)}
          />
        ))}
        <RutField
          id={`authorize-rut-${item.id}`}
          name="rut"
          label={foreign ? "Pasaporte o documento" : "RUT"}
          foreign={foreign}
          value={values.rut}
          error={errors.rut}
          onValueChange={(value) => change("rut", value)}
          onBlur={() => validate("rut")}
        />
      </div>
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={foreign}
          onChange={(event) => change("foreignDocument", event.target.checked ? "on" : "")}
          className="h-5 w-5 accent-primary"
        />
        Es extranjero (sin RUT chileno)
      </label>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} ${full}`}>
        {pending ? "Guardando…" : "Autorizar"}
      </button>
    </form>
  );
}

/** Los días de cada aviso de las que nadie retira (administración). */
export function ParcelSettingsForm({ settings, action }: { settings: ParcelSettings; action: ResultAction }) {
  const [state, formAction, pending] = useActionState(action, idle as ActionResult);
  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="parcel-reminder-days"
          name="reminderDays"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_REMINDER_DAYS}
          label="Recordar al vecino cada (días)"
          hint="Con 1, todos los días."
          defaultValue={String(settings.reminderDays)}
          required
        />
        <TextField
          id="parcel-admin-alert-days"
          name="adminAlertDays"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_ADMIN_ALERT_DAYS}
          label="Avisar a la administración a los (días)"
          hint="Contados desde que llegó."
          defaultValue={String(settings.adminAlertDays)}
          required
        />
      </div>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} ${full}`}>
        {pending ? "Guardando…" : "Guardar avisos"}
      </button>
    </form>
  );
}
