import { CommentForm } from "@/components/ui/CommentForm";
import type { ActionResult } from "@/components/ui/action-result";

export type MaintenanceCommentItem = {
  id: string;
  body: string;
  /** "Tú", "Gestión" o el nombre (la gestión ve quién escribió). */
  authorLabel: string;
  dateLabel: string;
};

type Props = {
  requestId: string;
  items: MaintenanceCommentItem[];
  maxLength: number;
  /** Sin acción: solo se leen (quien no reportó ni gestiona). */
  action?: (state: ActionResult, formData: FormData) => Promise<ActionResult>;
};

/** Preguntas y respuestas entre quien reportó (o su vivienda) y la gestión. */
export function MaintenanceComments({ requestId, items, maxLength, action }: Props) {
  if (!items.length && !action) return null;
  return (
    <div className="space-y-3">
      {items.length > 0 ? (
        <ul aria-label="Preguntas y respuestas" className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="space-y-1 rounded-2xl bg-surface p-3">
              <p className="whitespace-pre-line">{item.body}</p>
              <p className="text-xs text-muted">
                {item.authorLabel} · {item.dateLabel}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">¿Dudas sobre esta solicitud? Escríbele a la gestión.</p>
      )}
      {action && (
        <CommentForm
          id={`question-${requestId}`}
          fields={{ id: requestId }}
          maxLength={maxLength}
          action={action}
          label="Escribe una pregunta o respuesta"
          placeholder="Escribe una pregunta o respuesta…"
          submitLabel="Enviar"
        />
      )}
    </div>
  );
}
