"use client";

import Link from "next/link";
import { useState } from "react";
import { boothText, type BoothTerm } from "@/lib/booth-terms";
import { saveLogbookDraft } from "@/lib/logbook-draft";
import {
  MAX_PET_NOTICE_NOTE,
  PET_NOTICE_DISCRETION,
  petNoticeReasons,
  petNoticeReasonsFor,
  petNoticeText,
} from "@/lib/pet-notices";
import type { PetNoticeReason, PetSpecies } from "@/types/content";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { SelectField, TextareaField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { keepValues } from "@/components/ui/keep-values";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  petId: string;
  name: string;
  species: PetSpecies;
  /** Ya hay un aviso abierto: el nuevo lo reemplaza. */
  replaces: boolean;
  term: BoothTerm;
  /** Avisos de vecinos que calzan con esta mascota: si es la de uno, se cierra al avisar a la casa. */
  reports?: { value: string; label: string }[];
  /** Dónde anotarlo si no hay seguridad de cuál es; sin él, no se ofrece el enlace. */
  logbookHref?: string;
  /** Recibe `petId`, `reason`, `note` y, si corresponde, `seen` (fecas) y `reportId` ("none" si no es ninguno). */
  action: ResultAction;
};

/** Avisar a la casa de una mascota: qué pasó, una nota y, antes de enviar, lo que leerá la casa. */
export function PetNoticeForm({ petId, name, species, replaces, term, reports = [], logbookHref, action }: Props) {
  const [state, formAction, pending] = useResultAction(action, idle);
  const [reason, setReason] = useState<PetNoticeReason | "">("");
  const [note, setNote] = useState("");
  // * Controlados, con `keepValues`: si la acción falla, no se pierde lo elegido.
  const [reportId, setReportId] = useState("");
  const [seen, setSeen] = useState(false);
  const message = reason && petNoticeText({ reason, name, note });

  return (
    <form action={formAction} onReset={keepValues} className="space-y-3">
      <input type="hidden" name="petId" value={petId} />
      <Alert severity="warning">
        <span className="font-semibold">¿Hay seguridad de que es {name}?</span> Compárala con sus fotos. Si no, no
        avises al responsable{logbookHref ? " y " : "."}
        {logbookHref && (
          // * La nota ya escrita pasa al detalle del libro.
          <Link href={logbookHref} onClick={() => saveLogbookDraft({ text: note })} className="font-semibold underline">
            anótalo en el libro de novedades
          </Link>
        )}
        {logbookHref && "."}
      </Alert>
      {reports.length > 0 && (
        <SelectField
          id={`notice-report-${petId}`}
          name="reportId"
          label="¿Es la mascota que avisó un residente?"
          required
          value={reportId}
          onChange={(event) => setReportId(event.target.value)}
          hint="Si lo es, su aviso se cierra."
        >
          <option value="">Elige una opción</option>
          {reports.map((report) => (
            <option key={report.value} value={report.value}>
              Sí: {report.label}
            </option>
          ))}
          <option value="none">No, es otro caso</option>
        </SelectField>
      )}
      <SelectField
        id={`notice-reason-${petId}`}
        name="reason"
        label="¿Qué pasó?"
        required
        value={reason}
        onChange={(event) => setReason(event.target.value as PetNoticeReason | "")}
      >
        <option value="">Elige una opción</option>
        {petNoticeReasonsFor(species).map((option) => (
          <option key={option} value={option}>
            {boothText(petNoticeReasons[option].label, term)}
          </option>
        ))}
      </SelectField>
      {reason === "waste" && (
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="seen"
            required
            checked={seen}
            onChange={(event) => setSeen(event.target.checked)}
            className="h-5 w-5 shrink-0 accent-primary"
          />
          <span>Alguien vio a {name} o hay cámara. Si es una sospecha, no avises al responsable.</span>
        </label>
      )}
      <TextareaField
        id={`notice-note-${petId}`}
        name="note"
        rows={2}
        maxLength={MAX_PET_NOTICE_NOTE}
        required={reason === "other"}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        label={
          reason === "other" ? (
            "Cuéntale al responsable"
          ) : (
            <>
              ¿Dónde? <span className="font-normal text-muted">(opcional)</span>
            </>
          )
        }
        placeholder={reason === "other" ? "Ej: Rompió una bolsa de basura." : "Ej: En la plaza."}
        hint="No escribas la casa, la patente ni el nombre de quien avisó o fue afectado."
      />
      {message && (
        <div className="rounded-xl border border-border p-3 text-sm">
          <p className="font-semibold">La casa leerá:</p>
          <p className="break-words">
            {boothText(message.title, term)}
            {message.body && `. ${boothText(message.body, term)}`}
          </p>
        </div>
      )}
      {(reason === "trespass" || reason === "other") && (
        <p className="text-sm">¿Hubo daños o heridos? Anótalo también como reclamo en el libro de novedades.</p>
      )}
      <Alert severity="info">{boothText(PET_NOTICE_DISCRETION, term)}</Alert>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {replaces ? "Reemplazar el aviso" : "Avisar al responsable"}
      </button>
    </form>
  );
}
