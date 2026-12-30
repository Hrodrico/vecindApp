import Link from "next/link";
import type { AnnouncementKind, ImageAsset } from "@/types/content";
import { Media } from "@/components/ui/Media";
import { ChevronRightIcon, EyeIcon } from "@/components/ui/icons";
import { KindIcon } from "./KindIcon";

export type AnnouncementItem = {
  id: string;
  href: string;
  kind: AnnouncementKind;
  kindLabel: string;
  title: string;
  /** Comienzo del texto, sin las marcas de formato. */
  excerpt?: string;
  /** "Hoy, 10:00 – 13:00". */
  whenLabel?: string;
  /** Quién lo publicó y cuándo: "Conserjería · Hoy, 09:15". */
  metaLabel: string;
  cover?: ImageAsset;
  /** Quien mira aún no lo abre. */
  isNew: boolean;
  /** Cerrado: "Ya terminó", "Ya apareció". */
  closedLabel?: string;
  /** Solo para algunas viviendas: "Solo para Casa 3 y Casa 4". */
  audienceLabel?: string;
  /** Solo para quien publica: "Lo leyeron 32 de 50 viviendas". */
  readLabel?: string;
};

type Props = { item: AnnouncementItem; headingLevel?: 2 | 3 };

/**
 * Un aviso en el listado y en el inicio: la foto (o el ícono de su tipo) a la izquierda y, a la derecha, qué es,
 * cuándo y quién lo publicó. Toda la tarjeta lleva al aviso completo.
 */
export function AnnouncementCard({ item, headingLevel = 2 }: Props) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <article
      data-kind={item.kind}
      className="group relative flex items-start gap-3 rounded-2xl border border-border bg-background p-3 transition duration-200 focus-within:border-primary/40 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg active:translate-y-0 active:scale-[0.99] active:shadow-none motion-reduce:transform-none sm:gap-4 sm:p-4 dark:bg-[color-mix(in_oklab,var(--color-foreground)_5%,var(--color-background))]"
    >
      {item.cover ? (
        <Media
          image={item.cover}
          fallback={null}
          sizes="80px"
          className="h-16 w-16 shrink-0 rounded-xl sm:h-20 sm:w-20"
        />
      ) : (
        // * Cortes y seguridad, en el color de atención: es lo que no puede pasar inadvertido.
        <span
          className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl sm:h-20 sm:w-20 ${
            item.kind === "service" ? "bg-accent/30 text-accent-text" : "bg-primary/10 text-primary"
          }`}
        >
          <KindIcon kind={item.kind} className="h-7 w-7" />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-muted">
          {item.isNew && <span className="rounded-full bg-primary px-2 py-0.5 text-primary-foreground">Nuevo</span>}
          <span>{item.kindLabel}</span>
          {item.closedLabel && (
            <span className="rounded-full border border-border px-2 py-0.5 text-foreground">{item.closedLabel}</span>
          )}
        </p>
        <Heading className="leading-[1.5rem] font-semibold break-words group-hover:underline">
          {/* * El enlace cubre toda la tarjeta (::after), pero su nombre accesible es solo el título. */}
          <Link href={item.href} className="after:absolute after:inset-0 after:rounded-2xl">
            {item.title}
          </Link>
        </Heading>
        {item.whenLabel && <p className="text-sm font-semibold text-accent-text">{item.whenLabel}</p>}
        {item.excerpt && <p className="line-clamp-2 text-sm text-muted">{item.excerpt}</p>}
        <p className="pt-0.5 text-xs text-muted">{item.metaLabel}</p>
        {item.audienceLabel && <p className="text-xs text-muted">{item.audienceLabel}</p>}
        {item.readLabel && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <EyeIcon aria-hidden className="h-3.5 w-3.5 shrink-0" />
            {item.readLabel}
          </p>
        )}
      </div>
      <ChevronRightIcon aria-hidden className="h-5 w-5 shrink-0 self-center text-muted" />
    </article>
  );
}
