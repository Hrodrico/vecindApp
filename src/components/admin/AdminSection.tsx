import Link from "next/link";
import type { ReactNode } from "react";
import { HelpTip } from "@/components/ui/HelpTip";
import { ChevronRightIcon } from "@/components/ui/icons";

/** Una sección de un panel de Administración: su título, una explicación corta y lo que se cambia en ella. */
export function AdminSection({
  id,
  title,
  description,
  help,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  /** El resto de la explicación, en el signo de pregunta junto al título. */
  help?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div>
        <div className="flex items-center">
          <h3 id={id} className="text-lg font-semibold">
            {title}
          </h3>
          {help && <HelpTip about={title} text={help} />}
        </div>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** Tarjeta que lleva a una página de Administración. */
export function AdminLink({ href, title, description }: { href: string; title: string; description: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
    >
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{description}</span>
      </span>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
    </Link>
  );
}
