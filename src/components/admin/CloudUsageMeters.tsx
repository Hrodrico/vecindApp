import { Alert } from "@/components/ui/Alert";

export type CloudUsageMeterItem = {
  label: string;
  /** Ya formateados ("42 MB", "500 MB"). */
  used: string;
  limit: string;
  percent: number;
  warning: boolean;
  detail?: string;
};

type Props = {
  items: CloudUsageMeterItem[];
};

/** Espacio usado en la nube frente al límite del plan, con aviso al acercarse. */
export function CloudUsageMeters({ items }: Props) {
  const full = items.filter((item) => item.warning);
  return (
    <div className="space-y-3">
      {full.length > 0 && (
        <Alert severity="warning">
          {full.map((item) => item.label).join(" y ")} {full.length > 1 ? "están" : "está"} sobre el 80 % del plan
          gratis. Revisa los plazos de conservación o borra fotos antiguas antes de llegar al límite.
        </Alert>
      )}
      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.label} className="space-y-2 rounded-2xl border border-border bg-background p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{item.label}</span>
              <span className="text-sm text-muted">
                {item.used} de {item.limit} · {item.percent.toLocaleString("es-CL")} %
              </span>
            </div>
            <div
              role="meter"
              aria-label={item.label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(item.percent, 100)}
              aria-valuetext={`${item.used} de ${item.limit}`}
              data-warning={item.warning || undefined}
              className="h-2 overflow-hidden rounded-full bg-surface"
            >
              <div
                className={`h-full rounded-full forced-colors:bg-[CanvasText] ${item.warning ? "bg-accent" : "bg-primary"}`}
                style={{ width: `${Math.min(item.percent, 100)}%` }}
              />
            </div>
            {item.detail && <p className="text-sm text-muted">{item.detail}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
