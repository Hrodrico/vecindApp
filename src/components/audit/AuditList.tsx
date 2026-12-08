import { EmptyState } from "@/components/ui/EmptyState";
import { FileTextIcon } from "@/components/ui/icons";

export type AuditChangeItem = { field: string; before?: string; after?: string };

export type AuditItem = {
  id: string;
  /** Quién lo hizo, ej: "Ana Pérez (Administración)"; "El sistema" si fue una tarea automática. */
  actor: string;
  /** Ej: "borró la patente". */
  sentence: string;
  /** Sobre qué registro, ej: "BBCC-12 · Casa 7". */
  target?: string;
  /** Ej: "Hoy, 10:15". */
  when: string;
  /** Agregó, editó o borró: da el color del chip. */
  tone: "created" | "updated" | "deleted";
  toneLabel: string;
  changes: AuditChangeItem[];
};

type Props = { items: AuditItem[]; emptyText: string };

const toneClass: Record<AuditItem["tone"], string> = {
  created: "border-border text-muted",
  updated: "border-primary text-primary",
  deleted: "border-danger text-danger",
};

/** Cambios de la auditoría: quién hizo qué y cuándo, y al desplegar, qué cambió (antes → después). */
export function AuditList({ items, emptyText }: Props) {
  if (!items.length) return <EmptyState size="compact" icon={<FileTextIcon />} title={emptyText} />;

  return (
    <ul aria-label="Cambios" className="divide-y divide-border rounded-2xl border border-border bg-background">
      {items.map((item) => (
        <li key={item.id} className="space-y-2 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="min-w-0">
              <span className="font-semibold">{item.actor}</span> {item.sentence}
              {item.target && <span className="font-semibold"> {item.target}</span>}
            </p>
            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${toneClass[item.tone]}`}>
              {item.toneLabel}
            </span>
          </div>
          <p className="text-sm text-muted">{item.when}</p>
          {item.changes.length > 0 && (
            <details className="text-sm">
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-primary underline">
                Ver cambios ({item.changes.length})
              </summary>
              <dl className="mt-2 grid gap-x-4 gap-y-2 rounded-xl bg-surface p-3 sm:grid-cols-[auto_1fr]">
                {item.changes.map((change) => (
                  <div key={change.field} className="contents">
                    <dt className="font-semibold">{change.field}</dt>
                    <dd className="break-words">
                      {change.before !== undefined && change.after !== undefined ? (
                        <>
                          <span className="text-muted line-through">{change.before}</span> → <span>{change.after}</span>
                        </>
                      ) : (
                        <span>{change.after ?? change.before}</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
