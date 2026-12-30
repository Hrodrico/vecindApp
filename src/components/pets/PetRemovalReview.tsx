"use client";

import { MAX_PET_REMOVAL_TEXT } from "@/lib/pet-removals";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { ActionForm } from "@/components/ui/ActionForm";
import { buttonClass } from "@/components/ui/button-styles";
import { ConfirmSubmit } from "@/components/ui/ConfirmSubmit";
import { TextareaField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { keepValues } from "@/components/ui/keep-values";
import { useConfirmStep } from "@/components/ui/useConfirmStep";
import { useResultAction } from "@/components/ui/useNotifyResult";

export type PetRemovalItem = {
  id: string;
  petId: string;
  /** "Murió". */
  reason: string;
  note?: string;
  /** "Ana Pérez · Hoy, 09:15". */
  detail: string;
};

type Props = {
  name: string;
  request: PetRemovalItem;
  /** Recibe `id`, `petId`, `approve` ("true" o "false") y `reply`. */
  action: ResultAction;
};

/** La solicitud de baja en la ficha, para la administración: la autoriza o escribe por qué no. */
export function PetRemovalReview({ name, request, action }: Props) {
  // * Al abrir, el foco va al campo (autoFocus); al volver, a "No autorizar".
  const { asking: rejecting, ask: setRejecting, openerRef } = useConfirmStep();
  const { id, petId, reason, note, detail } = request;
  return (
    <section aria-labelledby={`baja-${id}`} className="space-y-3 rounded-2xl border border-border p-4">
      <div>
        <h2 id={`baja-${id}`} className="font-semibold">
          Piden la baja de {name}
        </h2>
        <p className="break-words">
          {reason}
          {note && `: ${note}`}
        </p>
        <p className="text-sm text-muted">{detail}</p>
      </div>
      {rejecting ? (
        <RejectForm request={request} action={action} onCancel={() => setRejecting(false)} />
      ) : (
        <ActionForm action={action} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="petId" value={petId} />
          <input type="hidden" name="approve" value="true" />
          <ConfirmSubmit
            label="Autorizar la baja"
            question={`¿Autorizar? ${name} sale del censo.`}
            confirmLabel="Sí, autorizar"
          />
          <button ref={openerRef} type="button" onClick={() => setRejecting(true)} className={buttonClass("secondary")}>
            No autorizar
          </button>
        </ActionForm>
      )}
    </section>
  );
}

type RejectProps = Pick<Props, "request" | "action"> & { onCancel: () => void };

function RejectForm({ request, action, onCancel }: RejectProps) {
  const [state, formAction, pending] = useResultAction(action, idle);
  return (
    <form action={formAction} onReset={keepValues} className="space-y-3">
      <input type="hidden" name="id" value={request.id} />
      <input type="hidden" name="petId" value={request.petId} />
      <input type="hidden" name="approve" value="false" />
      <TextareaField
        id={`removal-reply-${request.id}`}
        name="reply"
        rows={2}
        required
        autoFocus
        maxLength={MAX_PET_REMOVAL_TEXT}
        label="¿Por qué no se autoriza?"
        hint="Lo leen los titulares de la casa."
      />
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          Enviar respuesta
        </button>
        <button type="button" disabled={pending} onClick={onCancel} className={buttonClass("secondary")}>
          Volver
        </button>
      </div>
    </form>
  );
}
