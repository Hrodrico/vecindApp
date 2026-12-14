"use client";

import { useId } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { Alert } from "@/components/ui/Alert";
import type { ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { SelectField, TextareaField } from "@/components/ui/FormField";
import { useResultAction } from "@/components/ui/useNotifyResult";
import { FormMessage } from "@/components/ui/FormMessage";

/** Permiso por obra ya formateado para mostrarlo. */
export type WorkPermitItem = {
  id: string;
  /** "Estacionamiento 3" o, para el personal, "Casa 12 · Estacionamiento 3". */
  title: string;
  /** "Hoy – dom 27 dic". */
  daysLabel: string;
  /** "De 8:00 a 20:00". */
  scheduleLabel: string;
  plateLabel: string;
  description: string;
  /** Ya empezó: terminarlo abre la pausa en que solo la administración da otro. */
  started: boolean;
  /** Días hasta los que se puede extender. */
  extendDays: { value: string; label: string }[];
};

type Props = {
  item: WorkPermitItem;
  /** Para los titulares. Recibe `id`. */
  endAction?: ResultAction;
  /** Para la administración. Reciben `id` y `until` o `reason`. Sin ninguna acción, solo lectura. */
  extendAction?: ResultAction;
  cancelAction?: ResultAction;
  /** Días de la pausa. */
  pauseDays: number;
  maxReasonLength: number;
};

/** Un permiso por obra vigente o por empezar, con lo que puede hacer cada perfil en su menú ⋮. */
export function WorkPermitCard({ item, endAction, extendAction, cancelAction, pauseDays, maxReasonLength }: Props) {
  const titleId = useId();
  const actions: MenuAction[] = [];
  if (extendAction)
    actions.push({ id: "extend", label: "Extender", panel: <ExtendForm item={item} action={extendAction} /> });
  if (endAction)
    actions.push({
      id: "end",
      label: "Terminar permiso",
      destructive: true,
      panel: (
        <ActionForm action={endAction} className="grid gap-4">
          <input type="hidden" name="id" value={item.id} />
          <Alert severity="warning">
            <p className="font-semibold">¿Terminar el permiso por obra?</p>
            <p className="mt-0.5">
              {item.started
                ? `El estacionamiento queda libre de inmediato: retira tu vehículo. Durante los próximos ${pauseDays} días, solo la administración puede darte otro.`
                : "Aún no empieza: el estacionamiento queda libre y puedes registrar otro permiso."}
            </p>
          </Alert>
          <button type="submit" className={`${buttonClass("danger")} w-full sm:w-auto sm:justify-self-start`}>
            Terminar permiso
          </button>
        </ActionForm>
      ),
    });
  if (cancelAction)
    actions.push({
      id: "cancel",
      label: "Anular permiso",
      destructive: true,
      panel: <CancelForm item={item} action={cancelAction} maxReasonLength={maxReasonLength} />,
    });

  return (
    <article
      aria-labelledby={titleId}
      className="relative space-y-3 rounded-2xl border border-border bg-background p-4"
    >
      <div className="pr-12">
        <h3 id={titleId} className="font-semibold">
          {item.title}
        </h3>
        <p className="text-sm">
          {item.daysLabel} · {item.scheduleLabel}
        </p>
        <p className="text-sm text-muted">
          <span className="font-mono">{item.plateLabel}</span> · {item.description}
        </p>
      </div>
      <ActionMenu label={`Opciones del permiso: ${item.title}`} actions={actions} />
    </article>
  );
}

function ExtendForm({ item, action }: { item: WorkPermitItem; action: ResultAction }) {
  const [state, formAction, pending] = useResultAction(action, { status: "idle" });
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={item.id} />
      <SelectField
        id={`permit-until-${item.id}`}
        name="until"
        label="Nuevo último día"
        hint="Se avisa a la vivienda. Sigue en el mismo estacionamiento."
        defaultValue={item.extendDays[0]?.value}
        className="sm:max-w-sm"
      >
        {item.extendDays.map((day) => (
          <option key={day.value} value={day.value}>
            {day.label}
          </option>
        ))}
      </SelectField>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        Extender permiso
      </button>
    </form>
  );
}

function CancelForm({
  item,
  action,
  maxReasonLength,
}: {
  item: WorkPermitItem;
  action: ResultAction;
  maxReasonLength: number;
}) {
  const [state, formAction, pending] = useResultAction(action, { status: "idle" });
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={item.id} />
      <Alert severity="warning">
        <p className="font-semibold">¿Anular el permiso de {item.title}?</p>
        <p className="mt-0.5">El estacionamiento queda libre de inmediato y a la vivienda le llega el motivo.</p>
      </Alert>
      <TextareaField
        id={`permit-reason-${item.id}`}
        name="reason"
        label="Motivo"
        rows={2}
        maxLength={maxReasonLength}
        required
      />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("danger")} w-full sm:w-auto`}>
        Anular permiso
      </button>
    </form>
  );
}
