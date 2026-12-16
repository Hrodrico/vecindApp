"use client";

import { useActionState } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { DateField } from "@/components/ui/DateField";
import { FormMessage } from "@/components/ui/FormMessage";
import { SelectField } from "@/components/ui/FormField";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { TimeField } from "@/components/ui/TimeField";

type Props = {
  /** Hoy en la zona del condominio, "AAAA-MM-DD". */
  today: string;
  /** Opciones de anticipación del aviso, ej: `[{ value: 2, label: "2 días antes" }]`. */
  noticeOptions: { value: number; label: string }[];
  defaultNoticeDays: number;
  maxReasonLength: number;
  /** Recibe date, start, end, noticeDays y reason. */
  action: ResultAction;
};

const optional = <span className="font-normal text-muted">(opcional)</span>;

/** Programar una mantención de la app: cuándo, cuánto antes avisar y el motivo opcional. */
export function DowntimeScheduleForm({ today, noticeOptions, defaultNoticeDays, maxReasonLength, action }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  return (
    <form action={formAction} className="space-y-4">
      <DateField id="downtime-date" name="date" label="Día" required min={today} today={today} />
      <div className="grid grid-cols-2 gap-4">
        <TimeField id="downtime-start" name="start" label="Desde" required />
        <TimeField
          id="downtime-end"
          name="end"
          label="Hasta"
          required
          hint="Si es menor que el inicio, termina al día siguiente."
        />
      </div>
      <SelectField
        id="downtime-notice"
        name="noticeDays"
        label="Aviso fijo a la comunidad"
        defaultValue={String(defaultNoticeDays)}
        required
      >
        {noticeOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectField>
      <RichTextEditor
        id="downtime-reason"
        name="reason"
        label={<>Motivo {optional}</>}
        rows={3}
        maxLength={maxReasonLength}
        placeholder={"Ej:\n- Módulo de Mantención\n- Módulo de Encomiendas"}
        emojis={false}
      />
      <FormMessage state={state} reserveSpace />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        Programar y avisar
      </button>
    </form>
  );
}
