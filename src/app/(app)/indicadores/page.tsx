import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ModuleOff } from "@/app/(app)/ModuleOff";
import { site } from "@/lib/site";
import { canViewSnapshot, favoriteKey, MAX_INDICATOR_FAVORITES, monthLabel } from "@/lib/indicators";
import { getIndicatorFavorites } from "@/lib/data";
import { ADMIN_HREF, INDICATORS_ASSEMBLY_HREF, INDICATORS_CSV_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { Container } from "@/components/layout/Container";
import { BreakdownBars } from "@/components/indicators/BreakdownBars";
import { DonutChart } from "@/components/indicators/DonutChart";
import { FavoriteButton } from "@/components/indicators/FavoriteButton";
import { MonthlyChart } from "@/components/indicators/MonthlyChart";
import { StatTile } from "@/components/indicators/StatTile";
import { UnitRanking } from "@/components/indicators/UnitRanking";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChartIcon, DownloadIcon, HomeIcon, PrinterIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { CollapsiblePanel } from "@/components/ui/CollapsiblePanel";
import { navIcons } from "@/components/layout/navIcons";
import { panelIds, type PanelId } from "@/lib/collapsible-panels";
import { PageTools } from "@/components/ui/PageTools";
import { Skeleton, SkeletonGrid, SkeletonPage } from "@/components/ui/Skeleton";
import { loadIndicators } from "./load";
import { toggleIndicatorFavoriteAction } from "./actions";
import { indicatorHighlights, indicatorSections, itemAnchor, type SectionView } from "./view";

export const metadata: Metadata = {
  title: site.labels.indicators,
};

/** Indicadores: cómo se usa la app y cómo funciona la comunidad en los últimos 12 meses. */
export default function IndicatorsPage() {
  if (!site.modules.indicators) notFound();
  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.indicators}</h1>
        <p className="mt-1 max-w-prose text-muted">
          Totales del condominio en los últimos 12 meses. Se actualizan cada hora.
        </p>
      </header>
      <Suspense fallback={<IndicatorsSkeleton />}>
        <IndicatorsContent />
      </Suspense>
    </Container>
  );
}

async function IndicatorsContent() {
  const { resident, enabled, loaded } = await loadIndicators();
  if (!enabled) {
    return (
      <ModuleOff resident={resident}>
        Los indicadores están desactivados por la administración.
        {can(resident, "modules:manage") && (
          <>
            {" "}
            <Link href={ADMIN_HREF} className="font-semibold text-primary underline">
              Encenderlos en Administración
            </Link>
          </>
        )}
      </ModuleOff>
    );
  }
  if (!loaded) notFound();
  const { data, ctx } = loaded;
  const sections = indicatorSections(data, ctx);
  const changes = indicatorHighlights(data, ctx);
  const lastMonth = monthLabel(ctx.months[ctx.months.length - 2], ctx.locale, "long").split(" ")[0];
  const tools = [
    ...(canViewSnapshot(resident)
      ? [{ href: INDICATORS_ASSEMBLY_HREF, label: "Resumen para la asamblea", icon: <PrinterIcon /> }]
      : []),
    ...(can(resident, "indicators:detail")
      ? [{ href: INDICATORS_CSV_HREF, label: "Descargar CSV", icon: <DownloadIcon />, download: true }]
      : []),
  ];

  const favorites = new Set(await getIndicatorFavorites(resident.id));
  const star: Star = (sectionId, itemId, title) => {
    const key = favoriteKey(sectionId, itemId);
    return (
      <FavoriteButton
        itemKey={key}
        title={title}
        favorite={favorites.has(key)}
        action={toggleIndicatorFavoriteAction}
      />
    );
  };

  return (
    <>
      <PageTools label="Herramientas de los indicadores" items={tools} />
      <p className="text-sm text-muted">
        Marca con la estrella hasta {MAX_INDICATOR_FAVORITES} indicadores para verlos en tu inicio
        {favorites.size > 0 && ` (llevas ${favorites.size})`}.
      </p>
      {changes.length > 0 && (
        <section aria-labelledby="cambios" className="rounded-2xl border border-border p-4">
          <h2 id="cambios" className="font-semibold">
            Lo que cambió en {lastMonth}
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {changes.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
      )}
      {sections.length === 0 ? (
        <EmptyState
          icon={<ChartIcon />}
          title="Aún no hay indicadores"
          description="Aparecen cuando se usen los módulos de la app."
        />
      ) : (
        sections.map((section) => <IndicatorSection key={section.id} section={section} star={star} />)
      )}
    </>
  );
}

/** * El ícono y el panel de cada área: el ícono es el de su módulo en el menú; la caseta, el escudo. */
const sectionPanels: Record<SectionView["id"], { panel: PanelId; Icon: typeof ChartIcon }> = {
  "tu-vivienda": { panel: panelIds.indicatorsMine, Icon: HomeIcon },
  estacionamientos: { panel: panelIds.indicatorsParking, Icon: navIcons.parking },
  solicitudes: { panel: panelIds.indicatorsMaintenance, Icon: navIcons.maintenance },
  visitas: { panel: panelIds.indicatorsVisitors, Icon: navIcons.visitors },
  "libro-avisos": { panel: panelIds.indicatorsLogbook, Icon: navIcons.logbook },
  comunidad: { panel: panelIds.indicatorsCommunity, Icon: navIcons.community },
  caseta: { panel: panelIds.indicatorsBooth, Icon: ShieldCheckIcon },
};

/** La estrella de un indicador del área (`null` si la página no la muestra). */
type Star = (sectionId: SectionView["id"], itemId: string, title: string) => ReactNode;

/**
 * * Cada área: si tiene números destacados y un anillo, arriba en dos columnas (los números uno sobre otro a la
 * * izquierda y el anillo a la derecha) y abajo los gráficos por mes; si no, los números en una fila y todo lo demás
 * * en la grilla. Cada indicador lleva su estrella y un id, para llegar a él desde el inicio.
 */
function IndicatorSection({ section, star }: { section: SectionView; star: Star }) {
  const { panel, Icon } = sectionPanels[section.id];
  const lead = section.stats.length > 0 ? section.breakdowns.find((breakdown) => breakdown.donut) : undefined;
  const breakdowns = section.breakdowns.filter((breakdown) => breakdown !== lead);
  const stats = (className: string) => (
    <dl className={className}>
      {section.stats.map((stat) => (
        <StatTile
          key={stat.id}
          label={stat.label}
          value={stat.value}
          detail={stat.detail}
          anchorId={itemAnchor(section.id, stat.id)}
          action={star(section.id, stat.id, stat.label)}
        />
      ))}
    </dl>
  );
  return (
    <CollapsiblePanel id={panel} title={section.title} description={section.description} icon={<Icon />}>
      <div data-section={section.id} className="space-y-4">
        {lead ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {stats("grid auto-rows-fr gap-3")}
            <Breakdown section={section} breakdown={lead} star={star} />
          </div>
        ) : (
          section.stats.length > 0 && stats("grid gap-3 sm:grid-cols-2 lg:grid-cols-3")
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          {section.charts.map((chart) => (
            <div key={chart.id} id={itemAnchor(section.id, chart.id)} className="scroll-mt-24">
              <MonthlyChart
                {...chart}
                id={`${section.id}-${chart.id}`}
                currentLabel="mes en curso"
                action={star(section.id, chart.id, chart.title)}
              />
            </div>
          ))}
          {breakdowns.map((breakdown) => (
            <Breakdown key={breakdown.id} section={section} breakdown={breakdown} star={star} />
          ))}
          {section.rankings.map((item) => (
            <UnitRanking key={item.id} {...item} emptyText="Sin datos en estos meses." />
          ))}
          {section.link && (
            <Link href={section.link.href} className="font-semibold text-primary underline">
              {section.link.label}
            </Link>
          )}
        </div>
      </div>
    </CollapsiblePanel>
  );
}

function Breakdown({
  section,
  breakdown,
  star,
}: {
  section: SectionView;
  breakdown: SectionView["breakdowns"][number];
  star: Star;
}) {
  const action = star(section.id, breakdown.id, breakdown.title);
  return (
    <div id={itemAnchor(section.id, breakdown.id)} className="scroll-mt-24">
      {breakdown.donut ? (
        <DonutChart
          {...breakdown}
          {...breakdown.donut}
          id={`${section.id}-${breakdown.id}`}
          emptyText="Sin datos en estos meses."
          action={action}
        />
      ) : (
        <BreakdownBars {...breakdown} emptyText="Sin datos en estos meses." action={action} />
      )}
    </div>
  );
}

function IndicatorsSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-24 w-full" />
      <SkeletonGrid items={4} />
    </SkeletonPage>
  );
}
