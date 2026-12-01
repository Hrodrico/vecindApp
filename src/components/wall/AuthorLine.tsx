export type AuthorLineProps = {
  name: string;
  /** Vivienda desde la que escribe (el personal no tiene). */
  unitLabel?: string;
  /** Perfil visible como chip: Vecino, Comité, Conserjería, Administración… */
  roleLabel: string;
  dateLabel: string;
};

/** Quién escribió y cuándo: nombre, casa y un chip con su perfil. */
export function AuthorLine({ name, unitLabel, roleLabel, dateLabel }: AuthorLineProps) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span className="font-semibold">{name}</span>
      {unitLabel && <span className="text-muted">{unitLabel}</span>}
      <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-semibold">{roleLabel}</span>
      <span className="text-muted">· {dateLabel}</span>
    </p>
  );
}
