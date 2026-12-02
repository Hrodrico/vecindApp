export type AuthorLineProps = {
  /** Nombre corto (ej: "Ana Pérez"): el completo y la casa no se muestran en el muro. */
  name: string;
  /** Perfil visible como chip: Vecino, Comité, Conserjería, Administración… */
  roleLabel: string;
  dateLabel: string;
};

/** Quién escribió y cuándo: nombre, un chip con su perfil y la hora. */
export function AuthorLine({ name, roleLabel, dateLabel }: AuthorLineProps) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span className="font-semibold">{name}</span>
      <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-semibold">
        {roleLabel}
      </span>
      <span className="text-muted">· {dateLabel}</span>
    </p>
  );
}
