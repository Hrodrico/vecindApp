"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { certificateRequestText, MAX_PURPOSE, personLine, type CertificateDownload } from "@/lib/certificates";
import type { HouseholdMember } from "@/types/content";
import { idle, type ActionResult, type ResultAction } from "@/components/ui/action-result";
import { FormMessage } from "@/components/ui/FormMessage";
import { ClearableInput } from "@/components/ui/ClearableInput";
import { buttonClass } from "@/components/ui/button-styles";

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
  /** Con la sección "Certificado en PDF": lo emite al instante y reemplaza a la solicitud por correo. */
  pdf?: { action: (formData: FormData) => Promise<CertificateDownload> };
};

/**
 * Certificado de residencia: para quién (uno o varios de la vivienda, ej: la cónyuge lo pide para el
 * marido) y el motivo opcional. Es una vía o la otra: con el PDF encendido se descarga al instante; si no,
 * se pide por correo y se muestra tal como le llegará a la administración.
 */
export function ResidenceCertificateForm({ household, selfId, purposes, preview, action, pdf }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  const formRef = useRef<HTMLFormElement>(null);
  const [downloading, startDownload] = useTransition();
  const [downloadState, setDownloadState] = useState<ActionResult>(idle);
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

  function download() {
    if (!pdf || !formRef.current) return;
    const data = new FormData(formRef.current);
    setDownloadState(idle);
    startDownload(async () => {
      const result = await pdf.action(data);
      if (result.status === "success") saveFile(result.fileName, result.base64);
      setDownloadState({ status: result.status, message: result.message });
    });
  }

  const busy = pending || downloading;
  return (
    <form
      ref={formRef}
      action={pdf ? undefined : formAction}
      onSubmit={(event) => {
        if (!pdf) return;
        event.preventDefault();
        download();
      }}
      className="space-y-5"
    >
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

      {!pdf && (
        <section aria-labelledby="certificate-preview" className="space-y-2">
          <h2 id="certificate-preview" className="text-sm font-semibold">
            Así le llegará a la administración
          </h2>
          <p className="rounded-2xl border border-border bg-background p-4 text-sm whitespace-pre-line">{text}</p>
        </section>
      )}

      <FormMessage state={pdf ? downloadState : state} reserveSpace />
      {pdf && (
        <p className="text-sm text-muted">
          El PDF sale al instante, firmado por la administración y con un código QR que cualquiera puede escanear para
          verificarlo.
        </p>
      )}
      <button
        type="submit"
        disabled={busy || !selected.length}
        className={`${buttonClass("primary", "md")} w-full sm:w-auto`}
      >
        {pdf ? (downloading ? "Preparando el PDF…" : "Descargar PDF") : pending ? "Enviando…" : "Enviar solicitud"}
      </button>
    </form>
  );
}

/** Guarda el PDF en el equipo: un enlace temporal al archivo, como una descarga normal. */
function saveFile(fileName: string, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
