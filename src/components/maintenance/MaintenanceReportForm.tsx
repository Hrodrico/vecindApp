"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import { parseMaintenanceRequest, type MaintenanceField, type MaintenanceFormFields } from "@/lib/maintenance";
import type { MaintenanceCategory, PhotoRules } from "@/types/site";
import { SelectField, TextField } from "@/components/ui/FormField";
import type { ActionResult } from "@/components/ui/action-result";
import { FormMessage } from "@/components/ui/FormMessage";
import { notify } from "@/components/ui/notify";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { PhotoPicker } from "@/components/ui/PhotoPicker";
import type { Option } from "./types";

type StartResult =
  | { status: "success"; message: string; id: string }
  | { status: "error"; message: string; fieldErrors?: Partial<Record<MaintenanceField, string>> };

type Props = {
  categories: MaintenanceCategory[];
  /** Viviendas por las que puede reportar (la suya; el personal, todas). Vacía: solo espacios comunes. */
  units: Option[];
  rules: PhotoRules & { maxPhotos: number };
  /** Paso 1: valida y crea la solicitud; devuelve su id. */
  startAction: (fields: MaintenanceFormFields) => Promise<StartResult>;
  /** Paso 2: recibe `requestId`, `sortOrder` y `photo` (ya comprimida). */
  uploadAction: (formData: FormData) => Promise<ActionResult>;
  /** Ruta base del detalle: al terminar se abre `${detailBase}/<id>`. */
  detailBase: string;
  /** Problemas comunes pendientes: si alguno es de la categoría elegida, se avisa (posible duplicado). */
  similar?: { id: string; title: string; category: string; href: string }[];
  /** "A mí también me pasa" encendido: se sugiere sumarse en vez de reportar de nuevo. */
  supportEnabled?: boolean;
};

type Status = { status: "idle" } | { status: "error" | "working"; message: string };

/** Este formulario no usa `useActionState` (envía en pasos): no hay resultado del servidor que mostrar. */
const noServerResult = { status: "idle" } as const;

/**
 * Reportar un problema: de un espacio común (lo ve todo el condominio) o de una vivienda (la ven esa
 * vivienda y la gestión). Las fotos se comprimen en el celular y se suben de a una, como en el muro.
 */
export function MaintenanceReportForm({
  categories,
  units,
  rules,
  startAction,
  uploadAction,
  detailBase,
  similar = [],
  supportEnabled = false,
}: Props) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ status: "idle" });
  const initial: MaintenanceFormFields = {
    title: "",
    description: "",
    category: "",
    priority: "normal",
    scope: "common",
    unitId: units.length === 1 ? units[0].value : "",
  };
  const context = { categories, unitIds: units.map((unit) => unit.value) };
  const check = (values: MaintenanceFormFields) => {
    const parsed = parseMaintenanceRequest(values, context);
    return parsed.ok ? {} : parsed.fieldErrors;
  };
  const { values, errors, setErrors, validate, change } = useValidatedFields<MaintenanceFormFields, MaintenanceField>(
    initial,
    check,
    // * Constante (no un objeto nuevo en cada render): el hook trata un objeto distinto como un resultado nuevo.
    noServerResult,
  );
  const working = status.status === "working";
  const duplicates =
    values.scope === "common" && values.category ? similar.filter((s) => s.category === values.category) : [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = check(values);
    const first = Object.keys(found)[0];
    if (first) {
      setErrors(found);
      event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    try {
      // * Primero se comprimen todas: si una foto no sirve, no se crea nada.
      const photos = [];
      for (const [index, file] of files.entries()) {
        setStatus({ status: "working", message: `Comprimiendo foto ${index + 1} de ${files.length}…` });
        photos.push(await compressPhoto(file, rules));
      }
      setStatus({ status: "working", message: "Enviando…" });
      const started = await startAction(values);
      if (started.status === "error") {
        if (started.fieldErrors) setErrors(started.fieldErrors);
        setStatus({ status: "error", message: started.message });
        return;
      }
      for (const [index, photo] of photos.entries()) {
        setStatus({ status: "working", message: `Subiendo foto ${index + 1} de ${photos.length}…` });
        const upload = new FormData();
        upload.set("requestId", started.id);
        upload.set("sortOrder", String(index));
        appendPhoto(upload, photo);
        const uploaded = await uploadAction(upload);
        // * La solicitud ya quedó: se avisa la foto que falló, pero se abre igual.
        if (uploaded.status === "error") notify.error(uploaded.message);
      }
      notify.success(started.message);
      router.push(`${detailBase}/${started.id}`);
    } catch (error) {
      setStatus({
        status: "error",
        message: error instanceof Error && error.message ? error.message : "No se pudo enviar. Inténtalo de nuevo.",
      });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">¿Dónde es el problema?</legend>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="radio"
            name="scope"
            value="common"
            checked={values.scope === "common"}
            onChange={() => change("scope", "common")}
            className="h-5 w-5 accent-primary"
          />
          <span>
            <span className="font-semibold">En un espacio común</span>
            <span className="block text-sm text-muted">
              Ej: luminaria quemada, basurero roto, suciedad. La ve todo el condominio.
            </span>
          </span>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="radio"
            name="scope"
            value="unit"
            disabled={!units.length}
            checked={values.scope === "unit"}
            onChange={() => change("scope", "unit")}
            className="h-5 w-5 accent-primary"
          />
          <span>
            <span className="font-semibold">En una vivienda</span>
            <span className="block text-sm text-muted">
              Un problema entre la casa y la comunidad. La ven la vivienda y la gestión.
            </span>
          </span>
        </label>
      </fieldset>

      {values.scope === "unit" && units.length > 1 && (
        <SelectField
          id="maintenance-unit"
          name="unitId"
          label="Vivienda"
          value={values.unitId}
          error={errors.unitId}
          onChange={(e) => change("unitId", e.target.value)}
          onBlur={() => validate("unitId")}
        >
          <option value="" disabled>
            Elige la vivienda
          </option>
          {units.map((unit) => (
            <option key={unit.value} value={unit.value}>
              {unit.label}
            </option>
          ))}
        </SelectField>
      )}

      <TextField
        id="maintenance-title"
        name="title"
        label="¿Qué pasa?"
        placeholder="Ej: Luminaria quemada en el pasaje 3"
        autoComplete="off"
        value={values.title}
        error={errors.title}
        onChange={(e) => change("title", e.target.value)}
        onBlur={() => validate("title")}
      />

      <div>
        <label htmlFor="maintenance-description" className="mb-1 block text-sm font-semibold">
          Detalle <span className="font-normal text-muted">(opcional)</span>
        </label>
        <textarea
          id="maintenance-description"
          name="description"
          rows={3}
          value={values.description}
          onChange={(e) => change("description", e.target.value)}
          onBlur={() => validate("description")}
          aria-invalid={errors.description ? true : undefined}
          className="w-full rounded-xl border border-border bg-background p-3 text-base"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="maintenance-category"
          name="category"
          label="Categoría"
          value={values.category}
          error={errors.category}
          onChange={(e) => change("category", e.target.value)}
          onBlur={() => validate("category")}
        >
          <option value="" disabled>
            Elige una categoría
          </option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="maintenance-priority"
          name="priority"
          label="Prioridad"
          hint="Urgente: un riesgo o algo que no puede esperar (ej: portón que no cierra)."
          value={values.priority}
          onChange={(e) => change("priority", e.target.value)}
        >
          <option value="normal">Normal</option>
          <option value="urgent">Urgente</option>
        </SelectField>
      </div>

      {duplicates.length > 0 && (
        <aside aria-label="¿Ya lo reportaron?" className="space-y-2 rounded-2xl border border-primary p-4">
          <p className="font-semibold">¿Ya lo reportaron?</p>
          <p className="text-sm text-muted">
            {supportEnabled
              ? 'Si es uno de estos, ábrelo y toca "A mí también me pasa" en vez de reportarlo de nuevo.'
              : "Si es uno de estos, no hace falta reportarlo de nuevo."}
          </p>
          <ul className="space-y-1">
            {duplicates.map((request) => (
              <li key={request.id}>
                <Link
                  href={request.href}
                  className="inline-flex min-h-11 items-center font-semibold text-primary underline"
                >
                  {request.title}
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      )}

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">
          Fotos{" "}
          <span className="font-normal text-muted">
            (opcional, {files.length} de {rules.maxPhotos}; se comprimen antes de subir)
          </span>
        </legend>
        <PhotoPicker
          files={files}
          onChange={setFiles}
          max={rules.maxPhotos}
          onOverflow={() => setStatus({ status: "error", message: `Puedes subir hasta ${rules.maxPhotos} fotos.` })}
          disabled={working}
        />
      </fieldset>

      <FormMessage state={status} reserveSpace />
      <button
        type="submit"
        disabled={working}
        className="h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {working ? "Enviando…" : "Enviar"}
      </button>
    </form>
  );
}
