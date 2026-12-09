import Link from "next/link";
import { BellIcon } from "@/components/ui/icons";

type Props = {
  href: string;
  /** Globo con las no leídas ("9+" desde 10); null si no hay. */
  badge: string | null;
  /** Nombre accesible, ej: "Notificaciones, 3 sin leer". */
  label: string;
};

/** Campana del header, junto a la cuenta: lleva a las notificaciones y muestra cuántas faltan por leer. */
export function NotificationBell({ href, badge, label }: Props) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="relative flex h-9 w-9 items-center justify-center rounded-full text-foreground transition hover:bg-surface"
    >
      <BellIcon className="h-5 w-5" />
      {badge && (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] leading-none font-bold text-primary-foreground ring-2 ring-background"
        >
          {badge}
        </span>
      )}
    </Link>
  );
}
