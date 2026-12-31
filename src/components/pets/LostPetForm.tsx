"use client";

import { idle, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { TextareaField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  petId: string;
  name: string;
  /** Al actualizar un aviso que ya existe. */
  note?: string;
  /** Con un aviso abierto a su casa, dónde la vieron: parte escrito y se puede cambiar. */
  suggestedNote?: string;
  /** Si quien la reporta vive ahí: el aviso lleva su casa y su celular. */
  sharesContact: boolean;
  /** Recibe `petId` y `note`. */
  action: ResultAction;
};

/** Reportar una mascota perdida (o corregir el aviso): una nota opcional y el aviso a todo el condominio. */
export function LostPetForm({ petId, name, note, suggestedNote, sharesContact, action }: Props) {
  // * Con el éxito, el menú cambia ("Marcar encontrada") y este panel se cierra: se notifica al responder.
  const [state, formAction, pending] = useResultAction(action, idle);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="petId" value={petId} />
      <p>
        {note === undefined
          ? `Avisaremos a todo el condominio que se perdió ${name}, con su foto`
          : "El aviso se actualiza con la nueva nota"}
        {sharesContact ? ", tu casa y tu celular." : "."}
      </p>
      <TextareaField
        id={`lost-note-${petId}`}
        name="note"
        rows={3}
        maxLength={300}
        defaultValue={note ?? suggestedNote}
        label={
          <>
            ¿Dónde y cuándo? <span className="font-normal text-muted">(opcional)</span>
          </>
        }
        placeholder="Ej: Se escapó por el portón de visitas el martes en la tarde."
      />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {note === undefined ? "Avisar al condominio" : "Actualizar aviso"}
      </button>
    </form>
  );
}
