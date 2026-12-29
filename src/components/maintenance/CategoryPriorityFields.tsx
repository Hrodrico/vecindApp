import { SelectField } from "@/components/ui/FormField";
import type { Option } from "./types";

type Props = {
  /** Id de cada campo, según el prefijo del formulario. */
  id: (field: "category" | "priority") => string;
  categories: Option[];
  current: { category: string; priority: string };
};

/** Categoría y prioridad de una solicitud que se corrige (quien la reportó o la gestión). */
export function CategoryPriorityFields({ id, categories, current }: Props) {
  return (
    <>
      <SelectField id={id("category")} name="category" label="Categoría" defaultValue={current.category}>
        {categories.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectField>
      <SelectField id={id("priority")} name="priority" label="Prioridad" defaultValue={current.priority}>
        <option value="normal">Normal</option>
        <option value="urgent">Urgente</option>
      </SelectField>
    </>
  );
}
