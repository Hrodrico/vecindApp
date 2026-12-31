import { ClearableInput } from "./ClearableInput";
import { SearchIcon } from "./icons";

type Props = {
  id: string;
  /** Lo que se busca, ej: "Buscar por nombre, vivienda o patente". Es la etiqueta (oculta) y, sin `placeholder`, el texto de ayuda. */
  label: string;
  /** Texto de ayuda; por defecto, la etiqueta sin "Buscar por" ("Patente, nombre o vivienda"), para que no se corte en el celular. */
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
};

/** Buscador sobre una lista que filtra en el navegador mientras se escribe: con la lupa, como todo buscador. */
/** "Buscar por patente o vivienda" → "Patente o vivienda": la lupa ya dice que es un buscador. */
export function shortPlaceholder(label: string): string {
  const rest = label.replace(/^Buscar por\s+/i, "");
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

export function SearchField({ id, label, placeholder, value, onChange }: Props) {
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 z-10 h-5 w-5 -translate-y-1/2 text-muted"
      />
      <ClearableInput
        id={id}
        type="search"
        clearLabel="Borrar la búsqueda"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder ?? shortPlaceholder(label)}
        autoComplete="off"
        className="h-12 w-full rounded-xl border border-control bg-background pl-10 text-base"
      />
    </div>
  );
}
