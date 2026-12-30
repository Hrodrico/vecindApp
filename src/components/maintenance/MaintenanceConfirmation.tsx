"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { FormMessage } from "@/components/ui/FormMessage";
import { ClosingDetails } from "@/components/ui/CloseOnSuccess";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  requestId: string;
  /** Días que tiene quien reportó para responder; después se da por confirmada. */
  days: number;
  /** Recibe `id`, `ok` ("true" o "false") y, si no quedó bien, `note`. */
  action: ResultAction;
};

/** ¿Quedó resuelto? Quien reportó confirma o, si sigue el problema, la reabre con un comentario. */
export function MaintenanceConfirmation({ requestId, days, action }: Props) {
  // * Con la respuesta este bloque desaparece: se notifica al responder.
  const [state, formAction, pending] = useResultAction(action, idle);
  return (
    <section
      aria-labelledby={`confirm-${requestId}`}
      className="space-y-3 rounded-3xl border border-primary bg-background p-4 sm:p-5"
    >
      <h2 id={`confirm-${requestId}`} className="text-lg font-semibold">
        ¿Quedó resuelto?
      </h2>
      <p className="text-sm text-muted">
        Si no respondes en {days === 1 ? "1 día" : `${days} días`}, la daremos por resuelta.
      </p>
      <ActionForm action={action}>
        <input type="hidden" name="id" value={requestId} />
        <input type="hidden" name="ok" value="true" />
        <button
          type="submit"
          className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none sm:w-auto"
        >
          Sí, quedó resuelto
        </button>
      </ActionForm>
      <ClosingDetails className="group">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">
          No, sigue el problema
        </summary>
        <form action={formAction} className="mt-2 space-y-3">
          <input type="hidden" name="id" value={requestId} />
          <input type="hidden" name="ok" value="false" />
          <label htmlFor={`confirm-note-${requestId}`} className="block text-sm font-semibold">
            ¿Qué sigue pasando? <span className="font-normal text-muted">(opcional)</span>
          </label>
          <textarea
            id={`confirm-note-${requestId}`}
            name="note"
            rows={2}
            maxLength={500}
            className="w-full rounded-xl border border-control bg-background p-3 text-base"
          />
          <FormMessage state={state} />
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 w-full rounded-full border border-danger px-6 font-semibold text-danger transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-danger not-disabled:hover:text-danger-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
          >
            {pending ? "Enviando…" : "Reabrir la solicitud"}
          </button>
        </form>
      </ClosingDetails>
    </section>
  );
}
