import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";

type Props = {
  /** Id del título, único en la página. */
  headingId: string;
  people: { id: string; name: string; email?: string }[];
  /** Recibe `personId` y `active` ("true"). */
  action: ResultAction;
};

/** "Dados de baja": quienes ya no ingresan (vecinos o personal), con el botón para reactivarlos. Vacía, no se muestra. */
export function InactivePeople({ headingId, people, action }: Props) {
  if (!people.length) return null;
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-lg font-semibold">
        Dados de baja
      </h2>
      <p className="text-sm text-muted">No pueden ingresar. Se conserva su historial; si vuelven, reactívalos.</p>
      <ul className="divide-y divide-border rounded-2xl border border-border">
        {people.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="font-semibold">{person.name}</p>
              <p className="text-sm break-all text-muted">{person.email ?? "Sin correo"}</p>
            </div>
            <ActionForm action={action}>
              <input type="hidden" name="personId" value={person.id} />
              <input type="hidden" name="active" value="true" />
              <button
                type="submit"
                aria-label={`Reactivar a ${person.name}`}
                className={buttonClass("secondary", "sm")}
              >
                Reactivar
              </button>
            </ActionForm>
          </li>
        ))}
      </ul>
    </section>
  );
}
