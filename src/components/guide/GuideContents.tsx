type Props = {
  /** Las tareas de la guía; `id` es el ancla de su tarjeta (`GuideSectionCard`). */
  items: { id: string; title: string }[];
};

/** "En esta guía": el índice de una guía larga, para ir directo a una tarea. */
export function GuideContents({ items }: Props) {
  if (items.length < 2) return null;
  return (
    <nav aria-label="Contenido de la guía" className="rounded-2xl border border-border p-5">
      <p className="mb-2 font-semibold">En esta guía</p>
      <ul className="grid gap-1 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
            >
              {item.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
