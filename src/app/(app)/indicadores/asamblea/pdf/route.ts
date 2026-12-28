import { assemblyPdf } from "@/lib/assembly-pdf";
import { localDate } from "@/lib/datetime";
import { monthLabel } from "@/lib/indicators";
import { loadPdfBrand, loadPdfFonts } from "@/lib/pdf-assets";
import { PRODUCT_NAME, productYear } from "@/lib/product";
import { site } from "@/lib/site";
import { loadAssemblySummary } from "../load";

/** El resumen para la asamblea en PDF: lo mismo de su página, para el comité y la administración. */
export async function GET() {
  const summary = site.modules.indicators ? await loadAssemblySummary() : null;
  if (!summary) return new Response("No encontrado.", { status: 404 });
  const [brand, fonts] = await Promise.all([loadPdfBrand(), loadPdfFonts()]);
  const { sections, changes, months, locale, period } = summary;
  const pdf = await assemblyPdf({
    title: "Resumen para la asamblea",
    subtitle: period.range,
    dataUntil: `Datos hasta el ${period.today}`,
    brand,
    fonts,
    copyright: `© ${productYear(localDate(new Date(), site.timeZone))} ${PRODUCT_NAME}`,
    changes,
    months: months.map((month) => monthLabel(month, locale, "long")),
    sections: sections.map(({ title, description, stats, charts }) => ({
      title,
      description,
      stats,
      columns: charts.map((chart) => ({ title: chart.title, values: chart.points.map(({ display }) => display) })),
    })),
  });
  return new Response(pdf.slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="resumen-asamblea-${months[months.length - 1].slice(0, 7)}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
