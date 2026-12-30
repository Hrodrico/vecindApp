import {
  chipInput,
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
import { DateField } from "@/components/ui/DateField";
import { SelectField, TextField } from "@/components/ui/FormField";
import { MonthField } from "@/components/ui/MonthField";

type Props = {
  values: PetFormFields;
  errors: PetFieldErrors;
  change: (field: PetField, value: string) => void;
  validate: (field: PetField) => void;
};

const monthValue = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, "0")}`;

const optional = (text: string) => (
  <>
    {text} <span className="font-normal text-muted">(opcional)</span>
  </>
);

/** Lo obligatorio de la ficha: el nombre y qué animal es. */
export function PetBasicFields({ values, errors, change, validate }: Props) {
  return (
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
  );
}

/** Lo que ayuda a reconocerla si se pierde, todo opcional. */
export function PetMoreFields({ values, errors, change, validate, now }: Props & { now: Date }) {
  const year = now.getFullYear();
  const thisMonth = monthValue(year, now.getMonth());
  return (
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
          placeholder="Ej: Gris, pecho blanco, collar rojo"
          autoComplete="off"
          value={values.color}
          error={errors.color}
          onChange={(e) => change("color", e.target.value)}
          onBlur={() => validate("color")}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <MonthField
          id="pet-birth"
          name="birthMonth"
          label={optional("Nacimiento")}
          hint="El mes y el año, aunque sea aproximado."
          min={monthValue(year - 40, now.getMonth())}
          max={thisMonth}
          current={thisMonth}
          value={values.birthMonth}
          error={errors.birthMonth}
          onValueChange={(value) => change("birthMonth", value)}
          onBlur={() => validate("birthMonth")}
        />
      </div>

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
  );
}
