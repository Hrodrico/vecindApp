"use client";

import { useActionState, useState } from "react";
import { pinError } from "@/lib/concierges";
import { Alert } from "@/components/ui/Alert";
import { FieldError } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { PinField } from "./PinField";
import type { ConciergeAction } from "./types";

export type RosterItem = {
  id: string;
  name: string;
  pending: boolean;
  hasPin: boolean;
  /** Ej: "Bloqueado hasta las 10:15"; mientras tanto no se puede elegir. */
  lockedLabel?: string;
};

type Props = {
  roster: RosterItem[];
  pinLength: number;
  /** Recibe `conciergeId` y `pin`. */
  action: ConciergeAction;
  /**
   * "Sigo yo": quien trabajaba aquí y su turno se cerró por la hora sigue mientras llega el relevo, con solo su
   * PIN (sin elegir su nombre).
   */
  continueAs?: RosterItem;
};

/**
 * Inicio del turno en la caseta: cada conserje elige su nombre y escribe su PIN. La primera vez (o tras
 * restablecerlo), el PIN que escribe queda como el suyo.
 */
export function ShiftStartForm({ roster, pinLength, action, continueAs }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const [selected, setSelected] = useState(continueAs?.id ?? "");
  const [pin, setPin] = useState("");
  const [errors, setErrors] = useState<{ conciergeId?: string; pin?: string }>({});
  const current = continueAs ?? roster.find((item) => item.id === selected);
  const prefix = continueAs ? "turno-sigo" : "turno";
  // * La primera vez (o tras restablecerlo) el PIN que escriba queda como el suyo: exige atención, es una advertencia.
  const firstTime = Boolean(current && !current.hasPin);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        const found = {
          conciergeId: selected ? undefined : "Elige tu nombre.",
          pin: pinError(pin, pinLength) ?? undefined,
        };
        if (found.conciergeId || found.pin) {
          event.preventDefault();
          setErrors(found);
        }
      }}
      noValidate
      className="space-y-5"
    >
      {continueAs ? (
        <input type="hidden" name="conciergeId" value={continueAs.id} />
      ) : (
        <fieldset aria-describedby={errors.conciergeId ? "turno-nombre-error" : undefined}>
          <legend className="mb-2 text-sm font-semibold">¿Quién eres?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {roster.map((item) => (
              <label
                key={item.id}
                className={`flex min-h-14 items-center gap-3 rounded-2xl border border-border px-4 py-3 transition has-checked:border-primary has-checked:bg-primary/12 ${
                  item.lockedLabel ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-accent"
                }`}
              >
                <input
                  type="radio"
                  name="conciergeId"
                  value={item.id}
                  checked={selected === item.id}
                  disabled={Boolean(item.lockedLabel)}
                  aria-describedby={item.pending || item.lockedLabel ? `turno-${item.id}-estado` : undefined}
                  onChange={() => {
                    setSelected(item.id);
                    setErrors((current) => ({ ...current, conciergeId: undefined }));
                  }}
                  className="h-5 w-5 shrink-0 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block font-semibold">{item.name}</span>
                  {(item.pending || item.lockedLabel) && (
                    <span id={`turno-${item.id}-estado`} aria-hidden className="block text-sm text-muted">
                      {item.lockedLabel ?? "Reemplazo, pendiente de aprobación"}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
          {errors.conciergeId && <FieldError id="turno-nombre-error">{errors.conciergeId}</FieldError>}
        </fieldset>
      )}

      {firstTime && (
        <Alert severity="warning" id={`${prefix}-primera-vez`}>
          <span className="font-semibold">Es tu primera vez:</span> el PIN de {pinLength} dígitos que escribas quedará
          como el tuyo. No lo compartas.
        </Alert>
      )}
      <PinField
        id={`${prefix}-pin`}
        name="pin"
        label="PIN"
        centered
        length={pinLength}
        hint={`${pinLength} dígitos.`}
        describedBy={firstTime ? `${prefix}-primera-vez` : undefined}
        value={pin}
        error={errors.pin}
        onChange={(next) => {
          setPin(next);
          if (errors.pin) setErrors((current) => ({ ...current, pin: pinError(next, pinLength) ?? undefined }));
        }}
        onBlur={() => pin && setErrors((current) => ({ ...current, pin: pinError(pin, pinLength) ?? undefined }))}
      />

      <FormMessage state={state} />
      <div className="flex justify-center">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
        >
          {pending ? "Empezando…" : continueAs ? "Seguir con mi turno" : "Empezar turno"}
        </button>
      </div>
    </form>
  );
}
