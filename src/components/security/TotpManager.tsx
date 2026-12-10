"use client";

import Image from "next/image";
import { useState } from "react";
import { TotpCodeForm } from "@/components/auth/TotpCodeForm";
import type { ResultAction } from "@/components/ui/action-result";
import { FieldError } from "@/components/ui/FormField";

export type TotpSetup = { ok: true; factorId: string; qrCode: string; secret: string } | { ok: false; message: string };

type Props = {
  /** Si ya la tiene activa. */
  active: boolean;
  /** Server Action: prepara la activación (QR y clave). */
  startAction: () => Promise<TotpSetup>;
  /** Recibe `factorId` y `code`: el primer código de la app la activa. */
  confirmAction: ResultAction;
  /** Recibe `code`: desactivarla pide un código de la app. */
  disableAction: ResultAction;
};

/** La clave en grupos de 4, para copiarla a mano sin perderse. */
export function groupSecret(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(" ") ?? secret;
}

/**
 * App de códigos (Google Authenticator u otra): después del código del correo pide el de la app. Activarla:
 * escanear el QR (o copiar la clave) y escribir el primer código; desactivarla pide un código.
 */
export function TotpManager({ active, startAction, confirmAction, disableAction }: Props) {
  const [setup, setSetup] = useState<TotpSetup>();
  const [pending, setPending] = useState(false);

  async function start() {
    setPending(true);
    try {
      setSetup(await startAction());
    } finally {
      setPending(false);
    }
  }

  if (active) {
    return (
      <div className="space-y-3">
        <p className="text-sm">
          <span className="font-semibold text-primary">Activa.</span> Después del código del correo te pedimos el de la
          app.
        </p>
        <details className="group">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-primary underline">
            Desactivar la app de códigos
          </summary>
          <div className="pt-2">
            <TotpCodeForm
              action={disableAction}
              id="totp-disable"
              label="Código de la app"
              help="Para desactivarla, escribe el código que muestra ahora."
              submitLabel="Desactivar"
              pendingLabel="Desactivando…"
              secondary
            />
          </div>
        </details>
      </div>
    );
  }

  if (setup?.ok) {
    return (
      <div className="space-y-4">
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Abre tu app de códigos (Google Authenticator, Microsoft Authenticator u otra).</li>
          <li>Escanea este código QR o, si estás en el mismo celular, copia la clave.</li>
          <li>Escribe el código de 6 dígitos que aparece.</li>
        </ol>
        <div className="flex flex-wrap items-center gap-4">
          {/* * El QR lo arma Supabase (SVG en data URL): sin optimizar, no sale del navegador. */}
          <Image
            src={setup.qrCode}
            alt="Código QR para la app de códigos"
            width={176}
            height={176}
            unoptimized
            className="rounded-xl bg-white p-2"
          />
          <p className="min-w-0 text-sm">
            <span className="block text-muted">Clave</span>
            <span className="block font-mono font-semibold break-all select-all" data-totp-secret={setup.secret}>
              {groupSecret(setup.secret)}
            </span>
          </p>
        </div>
        <TotpCodeForm
          action={confirmAction}
          id="totp-confirm"
          label="Código de la app"
          submitLabel="Activar"
          pendingLabel="Activando…"
        >
          <input type="hidden" name="factorId" value={setup.factorId} />
        </TotpCodeForm>
        {/* * Vuelve atrás sin activarla: la clave a medias la descarta Supabase al empezar de nuevo. */}
        <button
          type="button"
          onClick={() => setSetup(undefined)}
          className="min-h-11 text-sm font-semibold text-primary underline"
        >
          Cancelar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Más seguridad: aunque alguien entre a tu correo, sin tu celular no entra a la app.
      </p>
      <button
        type="button"
        onClick={start}
        disabled={pending}
        className="min-h-11 w-full rounded-full border border-border px-6 font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Preparando…" : "Activar app de códigos"}
      </button>
      {setup && !setup.ok && (
        <div role="alert">
          <FieldError>{setup.message}</FieldError>
        </div>
      )}
    </div>
  );
}
