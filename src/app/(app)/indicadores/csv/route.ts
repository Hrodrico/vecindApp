import { indicatorsCsv } from "@/lib/indicators";
import { can } from "@/lib/roles";
import { loadIndicators } from "../load";
import { csvKeys, csvLabel } from "../view";

/**
 * * Los 12 meses en CSV, para el informe de la administración (lo abre Excel). Solo la administración: trae todo lo
 * * que ella ve, en totales del condominio (sin el detalle por vivienda), de las áreas con movimiento.
 */
export async function GET() {
  const { resident, loaded } = await loadIndicators();
  if (!loaded || !can(resident, "indicators:detail")) {
    return new Response("No encontrado.", { status: 404 });
  }
  const { data, ctx } = loaded;
  const csv = indicatorsCsv(data.rows, csvKeys(data, ctx), ctx.months, ctx.locale, (metric, dimension) =>
    csvLabel(metric, dimension, ctx),
  );
  const month = ctx.months[ctx.months.length - 1].slice(0, 7);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="indicadores-${month}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
