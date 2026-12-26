"use client";

import { useActionState, useState } from "react";
import { pinError } from "@/lib/concierges";
import { Alert } from "@/components/ui/Alert";
import { FieldError } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { buttonClass } from "@/components/ui/button-styles";
import { FingerprintIcon } from "@/components/ui/icons";
import { KeepScreen } from "@/components/ui/KeepScreen";
import { PasskeyQrPanel, type PasskeyPoll, type PasskeyStart } from "./PasskeyQrPanel";
import { PinField } from "./PinField";
import type { ConciergeAction } from "./types";
import type { ConciergePasskeyPurpose } from "@/types/content";

export type RosterItem = {
  id: string;
  name: string;
  pending: boolean;
  hasPin: boolean;
  /** Ej: "Bloqueado hasta las 10:15"; mientras tanto no entra con el PIN (con su huella, sí). */
  lockedLabel?: string;
  /** Registró su huella: con la huella encendida, se identifica con el QR. */
  hasPasskey?: boolean;
};

/** Huella encendida: el QR para quien ya la registró; el PIN queda de respaldo. */
export type FingerprintOption = {
  start: (conciergeId: string, purpose: ConciergePasskeyPurpose) => Promise<PasskeyStart>;
  poll: (id: string) => Promise<PasskeyPoll>;
  pollMs: number;
  /** Modo demo: el enlace del QR se puede abrir en este equipo. */
  showLink?: boolean;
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
  fingerprint?: FingerprintOption;
};

/**
 * Inicio del turno en la caseta: cada conserje elige su nombre y escribe su PIN. La primera vez (o tras
 * restablecerlo), el PIN que escribe queda como el suyo.
 */
export function ShiftStartForm({ roster, pinLength, action, continueAs, fingerprint }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const [selected, setSelected] = useState(continueAs?.id ?? "");
  const [pin, setPin] = useState("");
  const [errors, setErrors] = useState<{ conciergeId?: string; pin?: string }>({});
  // * Con huella, se parte por el QR; "Usar mi PIN" es el respaldo (la huella falla, el celular sin batería).
  const [withPin, setWithPin] = useState(false);
  const current = continueAs ?? roster.find((item) => item.id === selected);
  const prefix = continueAs ? "turno-sigo" : "turno";
  const canUseFingerprint = (item: RosterItem) => Boolean(fingerprint && item.hasPasskey);
  const byFingerprint = Boolean(fingerprint && current && canUseFingerprint(current) && !withPin);
  // * La primera vez (o tras restablecerlo) el PIN que escriba queda como el suyo: conviene saberlo, es informativo.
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
      <KeepScreen />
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
                  item.lockedLabel && !canUseFingerprint(item)
                    ? "cursor-not-allowed opacity-60"
                    : "cursor-pointer hover:border-accent"
                }`}
              >
                <input
                  type="radio"
                  name="conciergeId"
                  value={item.id}
                  checked={selected === item.id}
                  disabled={Boolean(item.lockedLabel) && !canUseFingerprint(item)}
                  aria-describedby={item.pending || item.lockedLabel ? `turno-${item.id}-estado` : undefined}
                  onChange={() => {
                    setSelected(item.id);
                    setWithPin(false);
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

      {byFingerprint && current && fingerprint ? (
        <div className="space-y-4">
          <PasskeyQrPanel
            key={current.id}
            conciergeId={current.id}
            name={current.name}
            purpose="verify"
            start={fingerprint.start}
            poll={fingerprint.poll}
            pollMs={fingerprint.pollMs}
            showLink={fingerprint.showLink}
          />
          <div className="flex justify-center">
            <button type="button" onClick={() => setWithPin(true)} className={buttonClass("secondary", "md")}>
              Usar mi PIN
            </button>
          </div>
        </div>
      ) : (
        pinStep()
      )}
    </form>
  );

  /**
   * El PIN: lo de siempre, y el respaldo de quien tiene huella. Se llama como función, no como componente: uno
   * declarado aquí se montaría de nuevo en cada tecla y el campo perdería el foco.
   */
  function pinStep() {
    return (
      <>
        {firstTime && (
          <Alert severity="info" id={`${prefix}-primera-vez`}>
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
        <div className="flex flex-wrap justify-center gap-2">
          <button type="submit" disabled={pending} className={`${buttonClass("primary", "md")} w-full sm:w-auto`}>
            {pending ? "Empezando…" : continueAs ? "Seguir con mi turno" : "Empezar turno"}
          </button>
          {current && canUseFingerprint(current) && (
            <button
              type="button"
              onClick={() => setWithPin(false)}
              className={`${buttonClass("secondary", "md")} w-full sm:w-auto`}
            >
              <FingerprintIcon className="h-5 w-5" />
              Usar mi huella
            </button>
          )}
        </div>
      </>
    );
  }
}
