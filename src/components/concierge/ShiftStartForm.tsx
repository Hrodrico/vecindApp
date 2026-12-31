"use client";

import { useActionState, useState, type ReactNode } from "react";
import { pinError } from "@/lib/concierges";
import type { QrLogo } from "@/lib/qr";
import { Alert } from "@/components/ui/Alert";
import { FormMessage } from "@/components/ui/FormMessage";
import { buttonClass } from "@/components/ui/button-styles";
import { BadgeIcon, FingerprintIcon, PlusIcon } from "@/components/ui/icons";
import { moveFocusIfLost } from "@/components/ui/keep-focus";
import { KeepScreen } from "@/components/ui/KeepScreen";
import { PASSKEY_PANEL_ID, PasskeyQrPanel, type PasskeyPoll, type PasskeyStart } from "./PasskeyQrPanel";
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
  /** El símbolo de la comunidad, al centro del QR. */
  logo?: QrLogo;
  /** Modo demo: el enlace del QR se puede abrir en este equipo. */
  showLink?: boolean;
};

type Props = {
  roster: RosterItem[];
  pinLength: number;
  /** Recibe `conciergeId` y `pin`. */
  action: ConciergeAction;
  /**
   * "Sigo yo": quien trabajaba aquí y su turno se cerró por la hora parte elegido, y sigue mientras llega el relevo
   * con solo su PIN o su huella.
   */
  continueAsId?: string;
  fingerprint?: FingerprintOption;
  /** El registro de quien no está en la lista: se abre en el mismo panel que el QR y el PIN. */
  replacement: ReactNode;
};

const FORM_ID = "turno-formulario";
const PANEL_ID = "turno-panel";
const PIN_ID = "turno-pin";
/** Hasta aquí, un nombre por fila en computador; con más, dos por fila para que la lista quepa sin bajar. */
const ONE_COLUMN_MAX = 4;

const firstName = (name: string) => name.split(" ")[0];

/**
 * Inicio del turno en la caseta: a un lado la lista de conserjes y al otro lo que hace quien se eligió (su huella con
 * el QR, su PIN o registrarse como reemplazo). Así todo está a la vista sin bajar y nada cambia de lugar: a la caseta
 * también la usan personas mayores, por eso los nombres y los pasos van en letra grande. En el celular, uno bajo el otro.
 * La primera vez (o tras restablecerlo), el PIN que escribe queda como el suyo.
 */
export function ShiftStartForm({ roster, pinLength, action, continueAsId, fingerprint, replacement }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const [selected, setSelected] = useState(continueAsId ?? "");
  const [replacing, setReplacing] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string>();
  // * Con huella, se parte por el QR; "Usar mi PIN" es el respaldo (la huella falla, el celular sin batería).
  const [withPin, setWithPin] = useState(false);
  const current = roster.find((item) => item.id === selected);
  const continuing = Boolean(current && current.id === continueAsId);
  const canUseFingerprint = (item: RosterItem) => Boolean(fingerprint && item.hasPasskey);
  const byFingerprint = Boolean(fingerprint && current && canUseFingerprint(current) && !withPin);
  // * La primera vez (o tras restablecerlo) el PIN que escriba queda como el suyo: conviene saberlo, es informativo.
  const firstTime = Boolean(current && !current.hasPin);

  const choose = (id: string) => {
    setSelected(id);
    setReplacing(false);
    setWithPin(false);
    // * El PIN de una persona nunca queda escrito para otra.
    setPin("");
    setError(undefined);
  };

  return (
    <div
      className={`grid items-start gap-4 lg:gap-6 ${
        roster.length > ONE_COLUMN_MAX ? "lg:grid-cols-2" : "lg:grid-cols-[2fr_3fr]"
      }`}
    >
      <div className="min-w-0 space-y-2">
        <fieldset className="min-w-0">
          <legend className="mb-2 text-lg font-semibold">¿Quién eres?</legend>
          <div className={`grid gap-2 sm:grid-cols-2 ${roster.length > ONE_COLUMN_MAX ? "" : "lg:grid-cols-1"}`}>
            {roster.map((item) => (
              <label
                key={item.id}
                className={`flex min-h-16 items-center gap-3 rounded-2xl border border-control px-4 py-2 transition has-checked:border-primary has-checked:bg-primary/12 ${
                  item.lockedLabel && !canUseFingerprint(item)
                    ? "cursor-not-allowed opacity-60"
                    : "cursor-pointer hover:border-accent"
                }`}
              >
                <input
                  type="radio"
                  // * Fuera del formulario en la página, pero suyo: así el registro del reemplazo no queda dentro de otro.
                  form={FORM_ID}
                  name="conciergeId"
                  value={item.id}
                  checked={selected === item.id}
                  disabled={Boolean(item.lockedLabel) && !canUseFingerprint(item)}
                  aria-describedby={item.pending || item.lockedLabel ? `turno-${item.id}-estado` : undefined}
                  onChange={() => choose(item.id)}
                  className="h-6 w-6 shrink-0 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block text-lg leading-[1.5rem] font-semibold wrap-anywhere">{item.name}</span>
                  {(item.pending || item.lockedLabel) && (
                    <span id={`turno-${item.id}-estado`} aria-hidden className="block text-sm text-muted">
                      {item.lockedLabel ?? "Reemplazo, pendiente de aprobación"}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {/* * El reemplazo es la excepción: discreto, bajo la lista. */}
        <button
          type="button"
          aria-expanded={replacing}
          aria-controls={PANEL_ID}
          onClick={() => {
            choose("");
            setReplacing(true);
          }}
          className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-2 text-left font-semibold text-primary transition hover:bg-accent/15 ${
            replacing ? "bg-primary/12" : ""
          }`}
        >
          <PlusIcon aria-hidden className="h-5 w-5 shrink-0" />
          No estoy en la lista
        </button>
      </div>

      <div id={PANEL_ID} className="min-w-0 rounded-3xl bg-surface p-4 sm:p-6">
        {replacing && replacement}
        {/* * Siempre montado: los nombres de la lista son campos suyos. */}
        <form
          id={FORM_ID}
          action={formAction}
          hidden={replacing}
          onSubmit={(event) => {
            const found = pinError(pin, pinLength) ?? undefined;
            if (!current || found) {
              event.preventDefault();
              setError(found);
            }
          }}
          noValidate
          className="space-y-4"
        >
          <KeepScreen />
          {current ? (
            <>
              <div>
                <h2 className="text-xl font-semibold wrap-anywhere">
                  {continuing
                    ? `${firstName(current.name)}, ¿sigues hasta que llegue el relevo?`
                    : `Hola, ${firstName(current.name)}`}
                </h2>
                {continuing && (
                  <p className="mt-1 text-muted">
                    Tu turno se cerró a la hora del cambio. Cuando llegue el relevo, toca “Terminar mi turno” en tu
                    menú, arriba.
                  </p>
                )}
              </div>
              {byFingerprint && fingerprint ? (
                <PasskeyQrPanel
                  key={current.id}
                  conciergeId={current.id}
                  name={current.name}
                  purpose="verify"
                  start={fingerprint.start}
                  poll={fingerprint.poll}
                  pollMs={fingerprint.pollMs}
                  logo={fingerprint.logo}
                  showLink={fingerprint.showLink}
                >
                  <button
                    type="button"
                    onClick={() => {
                      moveFocusIfLost(() => document.getElementById(PIN_ID));
                      setWithPin(true);
                    }}
                    className={buttonClass("secondary", "md")}
                  >
                    Usar mi PIN
                  </button>
                </PasskeyQrPanel>
              ) : (
                pinStep(current)
              )}
            </>
          ) : (
            <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center lg:min-h-72">
              <BadgeIcon aria-hidden className="h-10 w-10 text-primary" />
              <p className="text-xl font-semibold">Toca tu nombre para empezar</p>
            </div>
          )}
        </form>
      </div>
    </div>
  );

  /**
   * El PIN: lo de siempre, y el respaldo de quien tiene huella. Se llama como función, no como componente: uno
   * declarado aquí se montaría de nuevo en cada tecla y el campo perdería el foco.
   */
  function pinStep(person: RosterItem) {
    return (
      <>
        {firstTime && (
          <Alert severity="info" id="turno-primera-vez">
            <span className="font-semibold">Es tu primera vez:</span> el PIN de {pinLength} dígitos que escribas quedará
            como el tuyo. No lo compartas.
          </Alert>
        )}
        <PinField
          id={PIN_ID}
          name="pin"
          label="PIN"
          centered
          length={pinLength}
          hint={`${pinLength} dígitos.`}
          describedBy={firstTime ? "turno-primera-vez" : undefined}
          value={pin}
          error={error}
          onChange={(next) => {
            setPin(next);
            if (error) setError(pinError(next, pinLength) ?? undefined);
          }}
          onBlur={() => pin && setError(pinError(pin, pinLength) ?? undefined)}
        />

        <FormMessage state={state} />
        <div className="flex flex-wrap justify-center gap-2">
          <button type="submit" disabled={pending} className={`${buttonClass("primary", "md")} w-full sm:w-auto`}>
            {pending ? "Empezando…" : continuing ? "Seguir con mi turno" : "Empezar turno"}
          </button>
          {canUseFingerprint(person) && (
            <button
              type="button"
              onClick={() => {
                moveFocusIfLost(() => document.getElementById(PASSKEY_PANEL_ID));
                setWithPin(false);
              }}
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
