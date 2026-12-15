"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import {
  chipInput,
  parsePet,
  petSexLabels,
  petSexes,
  petSizeLabels,
  petSizes,
  petSpecies,
  petSpeciesLabels,
  type PetField,
  type PetFieldErrors,
  type PetFormFields,
} from "@/lib/pets";
import type { PhotoRules } from "@/types/site";
import type { ActionResult } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { DateField } from "@/components/ui/DateField";
import { SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { notify } from "@/components/ui/notify";
import { PhotoPicker } from "@/components/ui/PhotoPicker";
import { useValidatedFields } from "@/components/ui/useValidatedFields";

type SaveResult =
  | { status: "success"; message: string; id: string }
  | { status: "error"; message: string; fieldErrors?: PetFieldErrors };

type Option = { value: string; label: string };

type Props = {
  /** Viviendas en las que puede registrar (el titular, la suya; la administración, todas). Con una, no se pregunta. */
  units: Option[];
  /** Al editar: la ficha actual (las fotos se cambian aparte). Sin ella, registra una nueva con sus fotos. */
  initial?: PetFormFields;
  rules: PhotoRules & { maxPhotos: number };
  /** Guarda la ficha y devuelve su id. */
  saveAction: (fields: PetFormFields) => Promise<SaveResult>;
  /** Solo al registrar: recibe `petId` y `photo` (ya comprimida). */
  uploadAction?: (formData: FormData) => Promise<ActionResult>;
  /** Ruta de la ficha: al terminar se abre `${detailBase}/<id>`. */
  detailBase: string;
  /** Al editar, el botón para volver sin guardar. */
  cancel?: ReactNode;
  /** Instante del servidor: los años de nacimiento salen de él. */
  now: Date;
};

type Status = { status: "idle" } | { status: "error" | "working"; message: string };

const noServerResult = { status: "idle" } as const;
const months = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const emptyPet = (unitId: string): PetFormFields => ({
  unitId,
  name: "",
  species: "",
  speciesOther: "",
  sex: "",
  size: "",
  color: "",
  breed: "",
  birthMonth: "",
  nationalRegistry: "",
  chip: "",
  lastVaccineOn: "",
});

const optional = (text: string) => (
  <>
    {text} <span className="font-normal text-muted">(opcional)</span>
  </>
);

/**
 * Ficha de una mascota: obligatorios solo la foto, el nombre y el tipo, para que registrarla sea rápido; el resto
 * ayuda a reconocerla si se pierde. Las fotos se comprimen en el celular y se suben de a una, como en el muro.
 */
export function PetForm({ units, initial, rules, saveAction, uploadAction, detailBase, cancel, now }: Props) {
  const router = useRouter();
  const editing = Boolean(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ status: "idle" });
  const context = { unitIds: units.map((unit) => unit.value), now };
  const check = (values: PetFormFields): PetFieldErrors => {
    const parsed = parsePet(values, context);
    const errors = parsed.ok ? {} : { ...parsed.fieldErrors };
    if (!editing && !files.length) errors.photo = "Agrega al menos una foto.";
    return errors;
  };
  const { values, errors, setErrors, validate, change } = useValidatedFields<PetFormFields, PetField>(
    initial ?? emptyPet(units.length === 1 ? units[0].value : ""),
    (next) => {
      const fieldErrors = check(next);
      delete fieldErrors.photo;
      return fieldErrors;
    },
    noServerResult,
  );
  const [photoError, setPhotoError] = useState<string>();
  const working = status.status === "working";
  const year = now.getFullYear();
  const [birthYear = "", birthMonth = ""] = values.birthMonth.split("-");

  function setBirth(nextYear: string, nextMonth: string) {
    // * Se guarda "AAAA-MM" solo con ambos; con uno solo queda incompleto y la validación lo pide.
    const value = nextYear || nextMonth ? `${nextYear}-${nextMonth}` : "";
    change("birthMonth", value === "-" ? "" : value);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = check(values);
    const { photo, ...fieldErrors } = found;
    setPhotoError(photo);
    const first = Object.keys(found)[0];
    if (first) {
      setErrors(fieldErrors);
      event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    try {
      // * Primero se comprimen todas: si una foto no sirve, no se registra nada.
      const photos = [];
      for (const [index, file] of files.entries()) {
        setStatus({ status: "working", message: `Comprimiendo foto ${index + 1} de ${files.length}…` });
        photos.push(await compressPhoto(file, rules));
      }
      setStatus({ status: "working", message: "Guardando…" });
      const saved = await saveAction(values);
      if (saved.status === "error") {
        if (saved.fieldErrors) setErrors(saved.fieldErrors);
        setStatus({ status: "error", message: saved.message });
        return;
      }
      for (const [index, photo] of photos.entries()) {
        if (!uploadAction) break;
        setStatus({ status: "working", message: `Subiendo foto ${index + 1} de ${photos.length}…` });
        const upload = new FormData();
        upload.set("petId", saved.id);
        appendPhoto(upload, photo);
        const uploaded = await uploadAction(upload);
        // * La ficha ya quedó: se avisa la foto que falló (se agrega después desde Editar), pero se abre igual.
        if (uploaded.status === "error") notify.error(uploaded.message);
      }
      notify.success(saved.message);
      router.push(`${detailBase}/${saved.id}`);
    } catch (error) {
      setStatus({
        status: "error",
        message: error instanceof Error && error.message ? error.message : "No se pudo guardar. Inténtalo de nuevo.",
      });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {!editing && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">
            {rules.maxPhotos > 1 ? "Fotos" : "Foto"}{" "}
            <span className="font-normal text-muted">
              ({rules.maxPhotos > 1 ? `${files.length} de ${rules.maxPhotos}; ` : ""}que se le vea bien la cara y el
              cuerpo)
            </span>
          </legend>
          <PhotoPicker
            files={files}
            onChange={(next) => {
              setFiles(next);
              if (next.length) setPhotoError(undefined);
            }}
            max={rules.maxPhotos}
            label={rules.maxPhotos > 1 ? "Agregar fotos" : "Agregar foto"}
            onOverflow={() =>
              setStatus({
                status: "error",
                message:
                  rules.maxPhotos > 1 ? `Puedes subir hasta ${rules.maxPhotos} fotos.` : "Puedes subir una foto.",
              })
            }
            disabled={working}
          />
          {photoError && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {photoError}
            </p>
          )}
        </fieldset>
      )}

      {units.length > 1 && !editing && (
        <SelectField
          id="pet-unit"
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

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="pet-name"
          name="name"
          label="Nombre"
          autoComplete="off"
          value={values.name}
          error={errors.name}
          onChange={(e) => change("name", e.target.value)}
          onBlur={() => validate("name")}
        />
        <SelectField
          id="pet-species"
          name="species"
          label="Tipo"
          value={values.species}
          error={errors.species}
          onChange={(e) => change("species", e.target.value)}
          onBlur={() => validate("species")}
        >
          <option value="" disabled>
            Elige el tipo
          </option>
          {petSpecies.map((species) => (
            <option key={species} value={species}>
              {petSpeciesLabels[species]}
            </option>
          ))}
        </SelectField>
        {values.species === "other" && (
          <TextField
            id="pet-species-other"
            name="speciesOther"
            label="¿Qué animal es?"
            placeholder="Ej: Loro"
            autoComplete="off"
            value={values.speciesOther}
            error={errors.speciesOther}
            onChange={(e) => change("speciesOther", e.target.value)}
            onBlur={() => validate("speciesOther")}
          />
        )}
      </div>

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">
          Más datos <span className="font-normal text-muted">(opcionales: ayudan a reconocerla si se pierde)</span>
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="pet-sex"
            name="sex"
            label={optional("Sexo")}
            value={values.sex}
            error={errors.sex}
            onChange={(e) => change("sex", e.target.value)}
          >
            <option value="">Sin indicar</option>
            {petSexes.map((sex) => (
              <option key={sex} value={sex}>
                {petSexLabels[sex]}
              </option>
            ))}
          </SelectField>
          {values.species === "dog" && (
            <SelectField
              id="pet-size"
              name="size"
              label={optional("Tamaño")}
              value={values.size}
              error={errors.size}
              onChange={(e) => change("size", e.target.value)}
            >
              <option value="">Sin indicar</option>
              {petSizes.map((size) => (
                <option key={size} value={size}>
                  {petSizeLabels[size]}
                </option>
              ))}
            </SelectField>
          )}
          <TextField
            id="pet-breed"
            name="breed"
            label={optional("Raza")}
            placeholder="Ej: Mestiza"
            autoComplete="off"
            value={values.breed}
            error={errors.breed}
            onChange={(e) => change("breed", e.target.value)}
            onBlur={() => validate("breed")}
          />
          <TextField
            id="pet-color"
            name="color"
            label={optional("Color y señas")}
            placeholder="Ej: Café, mancha blanca en el pecho"
            autoComplete="off"
            value={values.color}
            error={errors.color}
            onChange={(e) => change("color", e.target.value)}
            onBlur={() => validate("color")}
          />
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">
            Nacimiento <span className="font-normal text-muted">(opcional, aproximado)</span>
          </legend>
          <div className="grid grid-cols-2 gap-4">
            <SelectField
              id="pet-birth-month"
              name="birthMonth"
              label={<span className="sr-only">Mes de nacimiento</span>}
              value={birthMonth}
              error={errors.birthMonth}
              onChange={(e) => setBirth(birthYear, e.target.value)}
            >
              <option value="">Mes</option>
              {months.map((label, index) => (
                <option key={label} value={String(index + 1).padStart(2, "0")}>
                  {label}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="pet-birth-year"
              name="birthYear"
              label={<span className="sr-only">Año de nacimiento</span>}
              value={birthYear}
              onChange={(e) => setBirth(e.target.value, birthMonth)}
            >
              <option value="">Año</option>
              {Array.from({ length: 31 }, (_, i) => String(year - i)).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </SelectField>
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="pet-registry"
            name="nationalRegistry"
            label={optional("¿Inscrita en el Registro Nacional?")}
            hint="Registro Nacional de Mascotas (Ley 21.020)."
            value={values.nationalRegistry}
            error={errors.nationalRegistry}
            onChange={(e) => change("nationalRegistry", e.target.value)}
          >
            <option value="">Sin indicar</option>
            <option value="yes">Sí</option>
            <option value="no">No</option>
          </SelectField>
          {values.nationalRegistry === "yes" && (
            <TextField
              id="pet-chip"
              name="chip"
              label={optional("Número de chip")}
              hint="15 dígitos."
              inputMode="numeric"
              autoComplete="off"
              className="[&_input]:font-mono"
              value={values.chip}
              error={errors.chip}
              onChange={(e) => change("chip", chipInput(e.target.value))}
              onBlur={() => validate("chip")}
            />
          )}
          <DateField
            id="pet-vaccine"
            name="lastVaccineOn"
            label={optional("Última vacuna")}
            max={now.toISOString().slice(0, 10)}
            today={now.toISOString().slice(0, 10)}
            value={values.lastVaccineOn}
            error={errors.lastVaccineOn}
            onValueChange={(value) => change("lastVaccineOn", value)}
            onBlur={() => validate("lastVaccineOn")}
          />
        </div>
      </fieldset>

      <FormMessage state={status} reserveSpace />
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="submit" disabled={working} className={`${buttonClass("primary")} w-full sm:w-auto`}>
          {working ? "Guardando…" : editing ? "Guardar cambios" : "Registrar mascota"}
        </button>
        {cancel}
      </div>
    </form>
  );
}
