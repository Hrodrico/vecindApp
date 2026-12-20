import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { canViewSnapshot, monthLabel } from "@/lib/indicators";
import { localDate } from "@/lib/datetime";
import { Container } from "@/components/layout/Container";
import { PrintButton } from "@/components/privacy/PrintButton";
import { BackLink } from "@/components/ui/BackLink";
import { SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { loadIndicators } from "../load";
import { INDICATORS_HREF, indicatorHighlights, indicatorSections } from "../view";

export const metadata: Metadata = {
  title: `Resumen para la asamblea · ${site.labels.indicators}`,
};

/**
 * * Resumen de los 12 meses para presentar en la asamblea: lo mismo de Indicadores en tablas, para imprimir o
 * * guardar como PDF desde el navegador. Para el comité y la administración (sin el detalle por vivienda).
 */
export default function AssemblySummaryPage() {
  if (!site.modules.indicators) notFound();
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10 print:py-0">
      <div className="print:hidden">
        <BackLink href={INDICATORS_HREF} to={site.labels.indicators} />
      </div>
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonList rows={6} />
          </SkeletonPage>
        }
      >
        <AssemblySummary />
      </Suspense>
    </Container>
  );
}

async function AssemblySummary() {
  const { resident, loaded } = await loadIndicators();
  if (!loaded || !canViewSnapshot(resident)) notFound();
  const { data, ctx } = loaded;
  // * Sin el detalle por vivienda, las horas por conserje ni "Tu vivienda": el resumen se muestra a toda la asamblea.
  const sections = indicatorSections({ ...data, units: [], concierges: [], mine: [] }, ctx).map((section) => ({
    ...section,
    rankings: [],
  }));
  const changes = indicatorHighlights(data, ctx);
  const first = monthLabel(ctx.months[0], ctx.locale, "long");
  const last = monthLabel(ctx.months[ctx.months.length - 1], ctx.locale, "long");
  const today = new Intl.DateTimeFormat(ctx.locale, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${localDate(ctx.now, ctx.timeZone)}T12:00:00Z`),
  );

  return (
    <article className="space-y-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-muted">{site.name}</p>
          <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Resumen para la asamblea</h1>
          <p className="mt-1 text-muted">
            De {first} a {last} (mes en curso hasta el {today}).
          </p>
        </div>
        <PrintButton label="Imprimir o guardar como PDF" />
      </header>

      {changes.length > 0 && (
        <section aria-labelledby="resumen-cambios" className="space-y-2">
          <h2 id="resumen-cambios" className="text-lg font-bold">
            Lo que cambió
          </h2>
          <ul className="list-disc space-y-1 pl-5">
            {changes.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
      )}

      {sections.length === 0 && <p className="text-muted">Aún no hay movimiento en estos meses.</p>}
      {sections.map((section) => (
        <section key={section.id} aria-labelledby={`resumen-${section.id}`} className="break-inside-avoid space-y-3">
          <h2 id={`resumen-${section.id}`} className="text-lg font-bold">
            {section.title}
          </h2>
          {section.stats.length > 0 && (
            <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {section.stats.map((stat) => (
                <div key={stat.label} className="flex justify-between gap-3 border-b border-border py-1">
                  <dt className="font-semibold">{stat.label}</dt>
                  <dd className="whitespace-nowrap tabular-nums">{stat.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {section.charts.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">{section.title} por mes</caption>
                <thead>
                  <tr className="text-left">
                    <th scope="col" className="py-1 pr-3 font-semibold">
                      Mes
                    </th>
                    {section.charts.map((chart) => (
                      <th key={chart.id} scope="col" className="py-1 pl-3 text-right font-semibold">
                        {chart.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ctx.months.map((month, index) => (
                    <tr key={month} className="border-t border-border">
                      <th scope="row" className="py-1 pr-3 text-left font-normal">
                        {monthLabel(month, ctx.locale, "long")}
                        {index === ctx.months.length - 1 && <span className="text-muted"> (en curso)</span>}
                      </th>
                      {section.charts.map((chart) => (
                        <td key={chart.id} className="py-1 pl-3 text-right tabular-nums">
                          {chart.points[index].display}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </article>
  );
}
