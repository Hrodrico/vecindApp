import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "./Skeleton";

type Props = {
  count: number;
  /** Singular y plural, ej: ["visita", "visitas"]. */
  noun: [string, string];
  /** Días buscados, "AAAA-MM-DD". */
  from: string;
  to: string;
};

const written = (day: string) => day.split("-").reverse().join("/");

/** Título de los resultados de un historial: "3 visitas del 22/12/2026 al 28/12/2026". */
export function HistoryResultsHeading({ count, noun, from, to }: Props) {
  return (
    <h2 id="resultados" className="text-lg font-semibold">
      {count} {count === 1 ? noun[0] : noun[1]}{" "}
      <span className="font-normal text-muted">
        del {written(from)} al {written(to)}
      </span>
    </h2>
  );
}

/** Mientras carga un historial: el buscador y la lista. */
export function HistorySkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection card>
        <SkeletonForm fields={2} />
      </SkeletonSection>
      <SkeletonSection>
        <SkeletonList rows={4} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
