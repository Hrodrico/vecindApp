import { localDate } from "@/lib/datetime";
import { canViewSnapshot, monthLabel } from "@/lib/indicators";
import { INDICATORS_ASSEMBLY_HREF } from "@/lib/navigation";
import { loadIndicators } from "../load";
import { indicatorHighlights, indicatorSections } from "../view";

export const ASSEMBLY_PDF_HREF = `${INDICATORS_ASSEMBLY_HREF}/pdf`;

/** Lo que muestran el resumen para la asamblea y su PDF; null si el módulo está apagado o el perfil no lo ve. */
export async function loadAssemblySummary() {
  const { resident, loaded } = await loadIndicators();
  if (!loaded || !canViewSnapshot(resident)) return null;
  const { data, ctx } = loaded;
  const { months, locale, timeZone, now } = ctx;
  // * Sin el detalle por vivienda, las horas por conserje ni "Tu vivienda": el resumen se muestra a toda la asamblea.
  const sections = indicatorSections({ ...data, units: [], concierges: [], mine: [] }, ctx).map((section) => ({
    ...section,
    rankings: [],
  }));
  const [first, last] = [months[0], months[months.length - 1]].map((month) => monthLabel(month, locale, "long"));
  const today = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${localDate(now, timeZone)}T12:00:00Z`),
  );
  return {
    sections,
    changes: indicatorHighlights(data, ctx),
    months,
    locale,
    period: { range: `De ${first} a ${last}`, today },
  };
}
