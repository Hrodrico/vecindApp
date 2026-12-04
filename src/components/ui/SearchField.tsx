import { ClearableInput } from "./ClearableInput";

type Props = {
  id: string;
  /** Lo que se busca, ej: "Buscar por nombre, vivienda o patente". Es la etiqueta (oculta) y el texto de ayuda. */
  label: string;
  value: string;
  onChange: (value: string) => void;
};

/** Buscador sobre una lista que filtra en el navegador mientras se escribe. */
export function SearchField({ id, label, value, onChange }: Props) {
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <ClearableInput
        id={id}
        type="search"
        clearLabel="Borrar la búsqueda"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        autoComplete="off"
        className="h-12 w-full rounded-xl border border-border bg-background px-3 text-base"
      />
    </div>
  );
}
