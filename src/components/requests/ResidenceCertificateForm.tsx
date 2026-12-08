"use client";

import { useActionState, useState } from "react";
import { certificateRequestText, MAX_PURPOSE, personLine } from "@/lib/certificates";
import type { HouseholdMember } from "@/types/content";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { FormMessage } from "@/components/ui/FormMessage";
import { ClearableInput } from "@/components/ui/ClearableInput";

type Props = {
  /** Personas activas de la vivienda; `selfId` parte marcada. */
  household: HouseholdMember[];
  selfId: string;
  /** Motivos sugeridos al escribir. */
  purposes: string[];
  /** Para la vista previa: la plantilla del condominio y sus datos (el servidor arma el texto final). */
  preview: {
    template: string;
    communityName: string;
    unitLabel: string;
    requesterName: string;
    locale: string;
    timeZone: string;
    /** ISO: la fecha del servidor, para que la vista previa no dependa del reloj del celular. */
    now: string;
  };
  /** Recibe `personIds` (uno o varios) y `purpose`. */
  action: ResultAction;
};

/**
 * Certificado de residencia: para quién (uno o varios de la vivienda, ej: la cónyuge lo pide para el
 * marido) y el motivo opcional. Muestra el correo tal como le llegará a la administración.
 */
export function ResidenceCertificateForm({ household, selfId, purposes, preview, action }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  const [selected, setSelected] = useState<string[]>(household.some((p) => p.id === selfId) ? [selfId] : []);
  const [purpose, setPurpose] = useState("");
  const people = household.filter((person) => selected.includes(person.id));
  const text = certificateRequestText(
    preview.template,
    { ...preview, people, purpose: purpose.trim() || undefined, date: new Date(preview.now) },
    preview.locale,
    preview.timeZone,
  );

  function toggle(id: string, checked: boolean) {
    setSelected((current) => (checked ? [...current, id] : current.filter((value) => value !== id)));
  }

  return (
    <form action={formAction} className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">¿Para quién es?</legend>
        {household.map((person) => (
          <label key={person.id} className="flex min-h-11 w-fit cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              name="personIds"
              value={person.id}
              checked={selected.includes(person.id)}
              onChange={(event) => toggle(person.id, event.target.checked)}
              className="h-5 w-5 accent-primary"
            />
            <span>
              {personLine(person)}
              {person.id === selfId && <span className="text-muted"> (tú)</span>}
            </span>
          </label>
        ))}
        <p className="text-xs text-muted">
          Puedes marcar a varias personas de tu vivienda: van en el mismo certificado.
        </p>
      </fieldset>

      <div>
        <label htmlFor="certificate-purpose" className="mb-1 block text-sm font-semibold">
          ¿Para qué lo necesitas? <span className="font-normal text-muted">(opcional)</span>
        </label>
        <ClearableInput
          id="certificate-purpose"
          clearLabel="Borrar el motivo"
          name="purpose"
          list="certificate-purposes"
          maxLength={MAX_PURPOSE}
          autoComplete="off"
          value={purpose}
          onChange={(event) => setPurpose(event.target.value)}
          placeholder="Ej: Registro Social de Hogares"
          className="h-12 w-full rounded-xl border border-border bg-background px-3 text-base"
        />
        <datalist id="certificate-purposes">
          {purposes.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      </div>

      <section aria-labelledby="certificate-preview" className="space-y-2">
        <h2 id="certificate-preview" className="text-sm font-semibold">
          Así le llegará a la administración
        </h2>
        <p className="rounded-2xl border border-border bg-background p-4 text-sm whitespace-pre-line">{text}</p>
      </section>

      <FormMessage state={state} reserveSpace />
      <button
        type="submit"
        disabled={pending || !selected.length}
        className="h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Enviando…" : "Enviar solicitud"}
      </button>
    </form>
  );
}
