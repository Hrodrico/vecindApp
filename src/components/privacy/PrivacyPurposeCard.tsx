import type { ReactNode } from "react";

type Props = {
  title: string;
  /** Ícono del módulo, junto al título. */
  icon?: ReactNode;
  /** Qué datos se guardan, como chips ("Nombre", "RUT o documento"). */
  data: string[];
  purpose: string;
  who: string;
  /** Cuánto se guardan, ya escritos con los plazos del condominio. */
  durations: string[];
};

/** Una finalidad del aviso de privacidad: qué datos, para qué, quién los ve y cuánto tiempo se guardan. */
export function PrivacyPurposeCard({ title, icon, data, purpose, who, durations }: Props) {
  return (
    <article className="space-y-4 rounded-2xl border border-border bg-background p-5">
      <h3 className="flex items-center gap-3 text-lg font-bold">
        {icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
            {icon}
          </span>
        )}
        {title}
      </h3>
      <dl className="space-y-3 text-sm">
        <div>
          <dt className="font-semibold">Datos</dt>
          <dd className="mt-2">
            <ul className="flex flex-wrap gap-2" aria-label={`Datos de ${title}`}>
              {data.map((item) => (
                <li key={item} className="rounded-full bg-surface px-3 py-1">
                  {item}
                </li>
              ))}
            </ul>
          </dd>
        </div>
        <div>
          <dt className="font-semibold">Para qué</dt>
          <dd className="mt-1 text-muted">{purpose}</dd>
        </div>
        <div>
          <dt className="font-semibold">Quién los ve</dt>
          <dd className="mt-1 text-muted">{who}</dd>
        </div>
        <div>
          <dt className="font-semibold">Cuánto tiempo</dt>
          {durations.map((duration) => (
            <dd key={duration} className="mt-1 text-muted">
              {duration}
            </dd>
          ))}
        </div>
      </dl>
    </article>
  );
}
