import Link from "next/link";
import type { LogbookKind } from "@/types/content";
import { CameraIcon, ChevronRightIcon } from "@/components/ui/icons";
import { stripRichText } from "@/lib/rich-text";

export type LogbookItem = {
  id: string;
  href: string;
  kind: LogbookKind;
  kindLabel: string;
  /** "14:30". */
  timeLabel: string;
  /** Fuera del libro del día (reclamos abiertos): "14 dic". */
  dayLabel?: string;
  activity: string;
  notes?: string;
  unitLabel?: string;
  /** El conserje de turno o "Conserjería". */
  authorLabel: string;
  /** Solo un reclamo: "Abierto" o "Cerrado". */
  statusLabel?: string;
  open: boolean;
  answered: boolean;
  edited: boolean;
  photoCount: number;
};

type Props = { item: LogbookItem; headingLevel?: 3 | 4 };

/**
 * Un registro del libro: la hora a la izquierda, como en el papel, y qué pasó, quién lo anotó y, en un reclamo, su
 * estado. Toda la tarjeta lleva al registro completo.
 */
export function LogbookEntryCard({ item, headingLevel = 3 }: Props) {
  const Heading = headingLevel === 3 ? "h3" : "h4";
  const meta = [item.authorLabel, item.unitLabel].filter(Boolean).join(" · ");
  return (
    <article
      data-kind={item.kind}
      className="group relative flex items-start gap-3 rounded-2xl border border-border bg-background p-3 transition duration-200 focus-within:border-primary/40 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg active:translate-y-0 active:scale-[0.99] active:shadow-none motion-reduce:transform-none sm:gap-4 sm:p-4 dark:bg-foreground/5"
    >
      <p className="w-14 shrink-0 pt-0.5 text-sm">
        {item.dayLabel && <span className="block text-xs text-muted">{item.dayLabel}</span>}
        <span className="font-mono font-semibold tabular-nums">{item.timeLabel}</span>
      </p>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-muted">
          {/* * Un reclamo abierto, en el color de atención: espera respuesta. */}
          <span
            className={
              item.kind === "complaint"
                ? `rounded-full px-2 py-0.5 ${item.open ? "bg-accent/30 text-accent-text" : "border border-border text-foreground"}`
                : undefined
            }
          >
            {item.statusLabel ? `${item.kindLabel} · ${item.statusLabel}` : item.kindLabel}
          </span>
          {item.answered && <span>Respondido</span>}
          {item.edited && <span>Corregido</span>}
        </p>
        <Heading className="leading-[1.5rem] font-semibold break-words group-hover:underline">
          {/* * El enlace cubre toda la tarjeta (::after), pero su nombre accesible es solo la actividad. */}
          <Link href={item.href} className="after:absolute after:inset-0 after:rounded-2xl">
            {item.activity}
          </Link>
        </Heading>
        {item.notes && <p className="line-clamp-2 text-sm text-muted">{stripRichText(item.notes)}</p>}
        <p className="flex flex-wrap items-center gap-x-2 pt-0.5 text-xs text-muted">
          <span>{meta}</span>
          {item.photoCount > 0 && (
            <span className="flex items-center gap-1">
              <CameraIcon aria-hidden className="h-3.5 w-3.5 shrink-0" />
              {item.photoCount === 1 ? "1 foto" : `${item.photoCount} fotos`}
            </span>
          )}
        </p>
      </div>
      <ChevronRightIcon aria-hidden className="h-5 w-5 shrink-0 self-center text-muted" />
    </article>
  );
}
