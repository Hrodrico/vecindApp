"use client";

import { useState, type FormEvent } from "react";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import { MAX_PET_REPORT_PLACE, petReportKinds, petReportSpecies, petReportTitle } from "@/lib/pet-reports";
import type { PetReportKind, PetReportSpecies } from "@/types/content";
import type { PhotoRules } from "@/types/site";
import type { ActionResult } from "@/components/ui/action-result";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { useClose } from "@/components/ui/CloseOnSuccess";
import { SelectField, TextareaField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { keepFocus } from "@/components/ui/keep-focus";
import { notify } from "@/components/ui/notify";
import { PhotoPicker } from "@/components/ui/PhotoPicker";

type Props = {
  /** Recibe `kind`, `species`, `place` y, si hay foto, `photo` y `thumb`. */
  action: (formData: FormData) => Promise<ActionResult>;
  /** Lo que otro vecino ya avisó en la última hora. */
  recent: { kind: PetReportKind; species: PetReportSpecies }[];
  /** "la conserjería" o como la llame el condominio. */
  boothLabel: string;
  /** `tel:` de la caseta, si está en el directorio. */
  boothTelHref?: string;
  rules: PhotoRules;
};

type Status = { status: "idle" } | { status: "working" | "error"; message: string };

/** Un vecino avisa a la caseta que vio una mascota suelta o fecas. No ve el censo ni de quién es. */
export function PetReportForm({ action, recent, boothLabel, boothTelHref, rules }: Props) {
  const close = useClose();
  const [kind, setKind] = useState<PetReportKind>("loose");
  const [species, setSpecies] = useState<PetReportSpecies | "">("");
  const [place, setPlace] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ status: "idle" });
  const working = status.status === "working";
  const already = recent.some((report) => report.kind === kind && report.species === species);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    // * El botón se deshabilita mientras se envía: si algo falla, el foco vuelve a él.
    const restoreFocus = keepFocus();
    try {
      const form = new FormData();
      form.set("kind", kind);
      form.set("species", species);
      form.set("place", place);
      if (files[0]) {
        setStatus({ status: "working", message: "Preparando la foto…" });
        appendPhoto(form, await compressPhoto(files[0], rules));
      }
      setStatus({ status: "working", message: "Enviando…" });
      const result = await action(form);
      if (result.status !== "success") {
        setStatus({ status: "error", message: result.status === "error" ? result.message : "No se pudo enviar." });
        return;
      }
      notify.success(result.message);
      setKind("loose");
      setSpecies("");
      setPlace("");
      setFiles([]);
      setStatus({ status: "idle" });
      close?.();
    } catch (error) {
      setStatus({
        status: "error",
        message: error instanceof Error && error.message ? error.message : "No se pudo enviar. Inténtalo de nuevo.",
      });
    } finally {
      restoreFocus();
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" aria-label="Avisar de una mascota">
      <Alert severity="info">
        <span className="font-semibold">Tu nombre no se muestra</span> a {boothLabel} ni a la otra casa. Si la mascota
        está herida o es agresiva, no esperes:{" "}
        {boothTelHref ? (
          <a href={boothTelHref} className="font-semibold underline">
            llama a {boothLabel}
          </a>
        ) : (
          <>llama a {boothLabel}</>
        )}
        .
      </Alert>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">¿Qué pasó?</legend>
        <div className="grid grid-cols-2 gap-2">
          {petReportKinds.map((option) => (
            <label
              key={option.value}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-control p-3 text-sm font-semibold transition-colors hover:border-accent hover:bg-accent/15 has-checked:border-primary has-checked:bg-primary/12 has-focus-visible:outline-2 has-focus-visible:outline-primary"
            >
              <input
                type="radio"
                name="kind"
                value={option.value}
                checked={kind === option.value}
                onChange={() => setKind(option.value)}
                disabled={working}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <SelectField
        id="report-species"
        name="species"
        label="¿Qué mascota es?"
        required
        value={species}
        disabled={working}
        onChange={(event) => setSpecies(event.target.value as PetReportSpecies | "")}
      >
        <option value="">Elige una opción</option>
        {petReportSpecies.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectField>
      {/* * Siempre está: un lector de pantalla no anuncia una región que aparece junto con su texto. */}
      <div aria-live="polite" className="text-sm empty:hidden">
        {already && species && (
          <p>
            <span className="font-semibold">
              Ya avisaron hace poco: {petReportTitle({ kind, species }).toLowerCase()}.
            </span>{" "}
            Si crees que es otro caso, avisa igual.
          </p>
        )}
      </div>
      <TextareaField
        id="report-place"
        name="place"
        label="¿Dónde?"
        rows={2}
        required
        maxLength={MAX_PET_REPORT_PLACE}
        placeholder="Ej: En la plaza, junto a los juegos."
        hint="No escribas tu nombre, tu casa ni de quién crees que es."
        value={place}
        disabled={working}
        onChange={(event) => setPlace(event.target.value)}
      />
      <PhotoPicker
        files={files}
        onChange={setFiles}
        max={1}
        disabled={working}
        label="Agregar una foto (opcional)"
        onOverflow={() => notify.error("Puedes enviar una foto.")}
      />
      <FormMessage state={status} />
      <button type="submit" disabled={working} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {working ? "Enviando…" : "Enviar aviso"}
      </button>
    </form>
  );
}
