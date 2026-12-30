import { ComboboxField } from "@/components/ui/ComboboxField";
import { DateField } from "@/components/ui/DateField";
import { ChevronDownIcon, CloseIcon } from "@/components/ui/icons";

export type Audience = "all" | "units";

type Props = {
  units: { value: string; label: string }[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  audience: Audience;
  onAudienceChange: (audience: Audience) => void;
  unitIds: string[];
  onUnitIdsChange: (unitIds: string[]) => void;
  unitError?: string;
  visibleUntil: string;
  onUntilChange: (value: string) => void;
  onUntilBlur: () => void;
  untilError?: string;
  /** Día actual en el condominio. */
  today: string;
};

/** A quién le llega y hasta cuándo se ve: casi nunca cambia, así que va plegado y con su valor a la vista. */
export function AudienceFields({
  units,
  open,
  onOpenChange,
  audience,
  onAudienceChange,
  unitIds,
  onUnitIdsChange,
  unitError,
  visibleUntil,
  onUntilChange,
  onUntilBlur,
  untilError,
  today,
}: Props) {
  const audienceText =
    audience === "all"
      ? "Para todo el condominio"
      : unitIds.length === 1
        ? "Para 1 vivienda"
        : `Para ${unitIds.length} viviendas`;
  const untilText =
    visibleUntil === today
      ? "se muestra solo hoy"
      : visibleUntil
        ? `se muestra hasta el ${visibleUntil.split("-").reverse().join("/")}`
        : "falta hasta cuándo se muestra";

  return (
    <details
      open={open}
      onToggle={(event) => onOpenChange(event.currentTarget.open)}
      className="group/options rounded-2xl border border-border"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block text-sm font-semibold">A quién y hasta cuándo</span>
          <span className="block text-sm text-muted">
            {audienceText} · {untilText}
          </span>
        </span>
        <ChevronDownIcon
          aria-hidden
          className="h-5 w-5 shrink-0 transition-transform duration-200 group-open/options:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="space-y-4 px-4 pb-4">
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">¿A quién le llega?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ["all", "A todo el condominio"],
                ["units", "Solo a algunas viviendas"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold has-checked:border-primary has-checked:bg-primary/12"
              >
                <input
                  type="radio"
                  name="audience"
                  value={value}
                  checked={audience === value}
                  onChange={() => onAudienceChange(value)}
                  className="h-4 w-4 accent-primary"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        {audience === "units" && (
          <div className="space-y-2">
            <ComboboxField
              // * Se vacía tras cada vivienda agregada, para escribir la siguiente de inmediato.
              key={unitIds.length}
              id="announcement-unit"
              name="unit"
              label="Agregar una vivienda"
              options={units.filter((unit) => !unitIds.includes(unit.value))}
              value=""
              onValueChange={(value) => {
                if (!value) return;
                onUnitIdsChange([...unitIds, value]);
              }}
              error={unitError}
              hint="Las demás no lo ven ni reciben nada."
              placeholder="Escribe el número, ej: 14"
              clearLabel="Borrar la vivienda"
              emptyMessage="Ninguna vivienda con ese número"
            />
            {unitIds.length > 0 && (
              <ul aria-label="Viviendas elegidas" className="flex flex-wrap gap-2">
                {unitIds.map((id) => {
                  const label = units.find((unit) => unit.value === id)?.label ?? id;
                  return (
                    <li
                      key={id}
                      className="flex min-h-11 items-center rounded-full border border-border pl-4 text-sm font-semibold"
                    >
                      {label}
                      <button
                        type="button"
                        onClick={() => onUnitIdsChange(unitIds.filter((unitId) => unitId !== id))}
                        aria-label={`Quitar ${label}`}
                        className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground"
                      >
                        <CloseIcon className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
        <DateField
          id="announcement-visibleUntil"
          name="visibleUntil"
          label="Se muestra hasta"
          hint="Después sale del inicio y queda en los anteriores."
          required
          min={today}
          today={today}
          value={visibleUntil}
          error={untilError}
          onValueChange={onUntilChange}
          onBlur={onUntilBlur}
          className="sm:max-w-xs"
        />
      </div>
    </details>
  );
}
