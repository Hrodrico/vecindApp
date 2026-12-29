import { nameInput } from "@/lib/form-schemas";
import { TextField } from "./FormField";

type Field = "firstName" | "lastName";

type Props = {
  /** Id de cada campo, según el prefijo del formulario. */
  id: (field: Field) => string;
  values: Record<Field, string>;
  errors: Partial<Record<Field, string>>;
  onChange: (field: Field, value: string) => void;
  onBlur: (field: Field) => void;
};

/** Nombre y apellido lado a lado, con mayúscula inicial al escribir. Para los formularios con `useValidatedFields`. */
export function NameFields({ id, values, errors, onChange, onBlur }: Props) {
  const field = (name: Field, label: string) => (
    <TextField
      id={id(name)}
      name={name}
      label={label}
      autoComplete="off"
      value={values[name]}
      error={errors[name]}
      onChange={(e) => onChange(name, nameInput(e.target.value))}
      onBlur={() => onBlur(name)}
    />
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {field("firstName", "Nombre")}
      {field("lastName", "Apellido")}
    </div>
  );
}
