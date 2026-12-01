import Link from "next/link";

type Props = {
  items: { href: string; label: string; current: boolean }[];
};

/** Filtro del muro por etiqueta: "Todo", "Navidad", "Avisos"… (cada uno muestra todos los años). */
export function TagFilter({ items }: Props) {
  return (
    <nav aria-label="Filtrar por etiqueta">
      <ul className="flex gap-2 overflow-x-auto pb-1">
        {items.map((item) => (
          <li key={item.href} className="shrink-0">
            <Link
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold transition ${
                item.current ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-surface"
              }`}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
