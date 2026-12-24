"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { TotpCodeForm } from "@/components/auth/TotpCodeForm";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { FingerprintIcon, FingerprintPlainIcon, TrashIcon } from "@/components/ui/icons";
import { notify } from "@/components/ui/notify";
import type { RegistrationChallengeResult } from "@/lib/webauthn";
import { usePasskeyCeremony, usePasskeySupport, type FinishPasskey } from "./usePasskeyCeremony";
import { EmptyState } from "@/components/ui/EmptyState";
import { buttonClass } from "@/components/ui/button-styles";
import { forgetDevicePasskey, rememberDevicePasskey, useDevicePasskeys } from "./device-passkeys";

export type PasskeyRow = {
  id: string;
  /** Ya formateado, ej: "Agregada el 7 dic. · Último uso: hoy, 10:15". */
  detail: string;
};

type Props = {
  passkeys: PasskeyRow[];
  /** Server Action: desafío para registrar una passkey en este dispositivo. */
  start: () => Promise<RegistrationChallengeResult>;
  /** Server Action: guarda la passkey. */
  finish: FinishPasskey;
  /** Recibe `id`. */
  deleteAction: ResultAction;
  /**
   * Con la app de códigos activa y la sesión sin verificarla (entró con la passkey), Supabase pide su
   * código antes de agregar o quitar passkeys: recibe `code`.
   */
  confirmAction?: ResultAction;
};

/** Passkeys de la persona: cada dispositivo con la suya (celular, computador); entra con huella o Face ID. */
export function PasskeyManager({ passkeys, start, finish, deleteAction, confirmAction }: Props) {
  const supported = usePasskeySupport();
  const { run, pending } = usePasskeyCeremony("register", start, finish);
  const deviceIds = useDevicePasskeys();
  const onDevice = passkeys.some((passkey) => deviceIds.includes(passkey.id));
  // * Quitarla no se deshace: pide confirmar, como las demás confirmaciones de la app.
  const [confirming, setConfirming] = useState<string | null>(null);

  /**
   * * Un botón suelto: el resultado sale como notificación, como en `ActionForm`. Si quedara junto al
   * * botón, no se iría nunca (ni al quitar una passkey).
   */
  async function register() {
    const result = await run();
    if (!result.ok) {
      notify.error(result.error);
      return;
    }
    if (result.id) rememberDevicePasskey({ id: result.id, credential: result.credential });
    notify.success("Passkey agregada: la próxima vez entra con un toque");
  }

  /** Solo cuando el servidor confirma que la quitó: si falló, la passkey todavía sirve. */
  const remove: ResultAction = async (state, formData) => {
    const result = await deleteAction(state, formData);
    if (result.status === "success") forgetDevicePasskey(String(formData.get("id")));
    return result;
  };

  return (
    <div className="space-y-3">
      {passkeys.length > 0 ? (
        <ul aria-label="Tus passkeys" className="space-y-2">
          {passkeys.map((passkey, index) => (
            <li
              key={passkey.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-background p-3"
            >
              <span className="flex min-w-0 items-center gap-3">
                <FingerprintPlainIcon className="h-6 w-6 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-x-2 font-semibold">
                    Passkey {index + 1}
                    {deviceIds.includes(passkey.id) && (
                      <span className="rounded-full bg-primary/12 px-2 py-0.5 text-xs font-semibold text-primary">
                        Este dispositivo
                      </span>
                    )}
                  </span>
                  <span className="block text-sm text-muted">{passkey.detail}</span>
                </span>
              </span>
              {!confirmAction && confirming !== passkey.id && (
                <button
                  type="button"
                  onClick={() => setConfirming(passkey.id)}
                  aria-label={`Quitar passkey ${index + 1}`}
                  className={`${buttonClass("danger", "sm")} shrink-0`}
                >
                  <TrashIcon className="h-4 w-4" />
                  Quitar
                </button>
              )}
              {!confirmAction && confirming === passkey.id && (
                <div className="basis-full space-y-3 rounded-xl bg-surface p-3">
                  <Alert severity="warning">
                    <p className="font-semibold">¿Quitar la passkey {index + 1}?</p>
                    <p className="mt-0.5">
                      {deviceIds.includes(passkey.id)
                        ? "Desde este dispositivo volverás a entrar con el código del correo."
                        : "Desde ese dispositivo volverás a entrar con el código del correo."}
                    </p>
                  </Alert>
                  <div className="flex flex-wrap gap-2">
                    <ActionForm action={remove}>
                      <input type="hidden" name="id" value={passkey.id} />
                      <button type="submit" className={buttonClass("danger", "sm")}>
                        <TrashIcon className="h-4 w-4" />
                        Quitar
                      </button>
                    </ActionForm>
                    <button
                      type="button"
                      onClick={() => setConfirming(null)}
                      className={buttonClass("secondary", "sm")}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState size="compact" icon={<FingerprintIcon />} title="Aún no tienes passkeys" />
      )}
      {confirmAction ? (
        <TotpCodeForm
          action={confirmAction}
          id="passkey-totp"
          label="Código de la app"
          help="Tienes la app de códigos activa: para agregar o quitar passkeys, escribe el código que muestra ahora."
          submitLabel="Confirmar"
          pendingLabel="Confirmando…"
        />
      ) : !supported ? (
        <p className="text-sm">Este navegador no permite passkeys.</p>
      ) : onDevice ? (
        <p className="text-sm text-muted">
          Este dispositivo ya tiene su passkey. Para entrar desde otro (celular o computador), agrégala desde ese
          dispositivo.
        </p>
      ) : (
        <button
          type="button"
          onClick={register}
          disabled={pending}
          className={`${buttonClass("primary")} w-full sm:w-auto`}
        >
          {pending ? "Esperando la huella…" : "Agregar passkey"}
        </button>
      )}
    </div>
  );
}
