import { ConciergePhoto } from "./ConciergePhoto";

export type OnDutyItem = {
  id: string;
  /** Solo el primer nombre. */
  name: string;
  /** "Conserje" o "Conserje de reemplazo". */
  roleLabel: string;
  photoSrc?: string;
  onDuty: boolean;
  /** "De turno hasta las 20:00" o "Ya terminó su turno de hoy". */
  detail: string;
};

/** "En la caseta": quién atiende ahora y quiénes vinieron hoy, para que los vecinos sepan con quién hablan. */
export function OnDutyCard({ items, headingClass = "text-lg" }: { items: OnDutyItem[]; headingClass?: string }) {
  return (
    <section aria-labelledby="en-la-caseta" className="space-y-3">
      <h2 id="en-la-caseta" className={`font-semibold ${headingClass}`}>
        En la caseta
      </h2>
      <div className="space-y-4 rounded-3xl border border-border bg-surface p-4 sm:p-5">
        {!items.some((item) => item.onDuty) && <p className="text-muted">Nadie se ha identificado en este turno.</p>}
        {items.length > 0 && (
          <ul className="space-y-4">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-4">
                <ConciergePhoto
                  name={item.name}
                  src={item.photoSrc}
                  className={item.onDuty ? "h-20 w-20" : "h-12 w-12"}
                />
                {/* * Con letra muy grande no cabe junto a la foto: baja. */}
                <div className="min-w-0 flex-1 basis-32">
                  <p className={item.onDuty ? "text-lg font-semibold" : "font-semibold"}>{item.name}</p>
                  <p className="text-sm">{item.roleLabel}</p>
                  <p className="text-sm text-muted">{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
