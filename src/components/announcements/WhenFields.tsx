"use client";

import { DateField } from "@/components/ui/DateField";
import { TimeField } from "@/components/ui/TimeField";

type Field = "eventOn" | "fromTime" | "toTime";

type Props = {
  values: Record<Field, string>;
  errors: Partial<Record<Field, string>>;
  onChange: (field: Field, value: string) => void;
  onBlur: (field: Field) => void;
  /** Primer día que se puede elegir; al corregir uno antiguo, su propia fecha. */
  min: string;
};

/** Qué día ocurre y, si se sabe, desde y hasta qué hora. */
export function WhenFields({ values, errors, onChange, onBlur, min }: Props) {
  const field = (name: Field) => ({
    id: `announcement-${name}`,
    name,
    value: values[name],
    error: errors[name],
    onValueChange: (value: string) => onChange(name, value),
    onBlur: () => onBlur(name),
  });
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold">
        ¿Cuándo? <span className="font-normal text-muted">(opcional)</span>
      </legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <DateField {...field("eventOn")} label="Día" min={min} className="col-span-2 sm:col-span-1" />
        <TimeField {...field("fromTime")} label="Desde las" />
        <TimeField {...field("toTime")} label="Hasta las" />
      </div>
    </fieldset>
  );
}
