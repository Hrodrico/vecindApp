import { CalendarIcon } from "@/components/ui/icons";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";

export type UpcomingEventItem = {
  id: string;
  title: string;
  /** Ej: "sáb 20 dic, 19:00". */
  whenLabel: string;
  location?: string;
  linkUrl?: string;
  note?: string;
};

type Props = {
  event: UpcomingEventItem;
  /**
   * Con `dismissAction` (inicio del vecino): botón para ocultarlo. Con `deleteAction` (gestión del
   * muro): botón para quitarlo para todos. Ambas reciben `id`.
   */
  dismissAction?: (formData: FormData) => Promise<void>;
  deleteAction?: ResultAction;
};

/** Aviso de un evento próximo. Solo informativo: la inscripción va por su enlace. */
export function UpcomingEventCard({ event, dismissAction, deleteAction }: Props) {
  const titleId = `evento-${event.id}`;
  return (
    <section
      aria-labelledby={titleId}
      className="flex gap-4 rounded-3xl border border-accent bg-[color-mix(in_oklab,var(--color-accent)_20%,var(--color-background))] p-5"
    >
      <CalendarIcon className="h-10 w-10 shrink-0 text-accent-text" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-semibold text-accent-text">Próximo evento</p>
        <h2 id={titleId} className="text-lg font-semibold">
          {event.title}
        </h2>
        <p className="text-sm">
          {event.whenLabel}
          {event.location && ` · ${event.location}`}
        </p>
        {event.note && <p className="text-sm text-muted">{event.note}</p>}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {event.linkUrl && (
            <a
              href={event.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none"
            >
              Inscribirse o más información
            </a>
          )}
          {dismissAction && (
            <form action={dismissAction}>
              <input type="hidden" name="id" value={event.id} />
              <button
                type="submit"
                aria-label={`Ocultar el aviso de ${event.title}`}
                className={buttonClass("secondary", "sm")}
              >
                Ocultar
              </button>
            </form>
          )}
          {deleteAction && (
            <ActionForm action={deleteAction}>
              <input type="hidden" name="id" value={event.id} />
              <button
                type="submit"
                aria-label={`Quitar el aviso de ${event.title} para todos`}
                className={buttonClass("secondary", "sm")}
              >
                Quitar para todos
              </button>
            </ActionForm>
          )}
        </div>
      </div>
    </section>
  );
}
