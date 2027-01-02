"use client";

import Form from "next/form";
import { useState } from "react";
import { REPLACEMENT_FIELDS } from "@/lib/replacement";
import { buttonClass } from "@/components/ui/button-styles";
import { DateField } from "@/components/ui/DateField";
import { controlClass } from "@/components/ui/FormField";
import { Select } from "@/components/ui/Select";

export type ReplacementNotice = {
  /** La página para publicar un aviso: recibe `conserje` y el período en la URL. */
  action: string;
  /** Hoy en el condominio. */
  today: string;
  /** Turnos del día; vacío si hay uno solo de 24 horas. */
  shifts: { value: string; label: string }[];
};

/** Cuándo atiende el reemplazo: con eso, el aviso a la comunidad y su ficha se abren ya escritos. */
export function ReplacementNoticeForm({ id, action, today, shifts }: ReplacementNotice & { id: string }) {
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState("");
  return (
    <Form action={action} className="space-y-4">
      <input type="hidden" name="conserje" value={id} />
      <div className="grid gap-3 *:min-w-0 sm:grid-cols-2">
        <DateField
          id={`replacement-from-${id}`}
          name={REPLACEMENT_FIELDS.from}
          label="Desde"
          value={from}
          onValueChange={(value) => {
            setFrom(value);
            if (to && to < value) setTo("");
          }}
          min={today}
          today={today}
          required
        />
        <DateField
          id={`replacement-to-${id}`}
          name={REPLACEMENT_FIELDS.to}
          label="Hasta (si son varios días)"
          value={to}
          onValueChange={setTo}
          min={from || today}
          today={today}
          placeholder="Solo un día"
        />
      </div>
      {shifts.length > 0 && (
        <div>
          <label htmlFor={`replacement-shift-${id}`} className="mb-1 block text-sm font-semibold">
            Turno
          </label>
          {/* * Sin un turno de partida: uno equivocado llegaría a toda la comunidad. */}
          <Select
            id={`replacement-shift-${id}`}
            name={REPLACEMENT_FIELDS.shift}
            defaultValue=""
            required
            className={controlClass()}
            wrapperClassName="block w-full"
          >
            <option value="" disabled>
              Elige el turno
            </option>
            {shifts.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
            <option value="todos">Todos los turnos</option>
          </Select>
        </div>
      )}
      <p className="text-muted">El aviso se abre escrito y con su ficha. Lo revisas antes de publicarlo.</p>
      <button type="submit" className={buttonClass("primary", "sm")}>
        Preparar el aviso
      </button>
    </Form>
  );
}
