import { site } from "@/lib/site";
import { getEnabledFeatures, getEnabledModules, getIndicators, getMyIndicators, getUnits } from "@/lib/data";
import { indicatorMonths } from "@/lib/indicators";
import { isUnitHolder } from "@/lib/residents";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import type { IndicatorContext } from "./view";

/**
 * * Lo que necesitan la página, el CSV y el resumen para la asamblea: la sesión, si el módulo está encendido y,
 * * si lo está, los indicadores que el perfil ve con su contexto (meses, módulos, config del condominio).
 */
export async function loadIndicators() {
  const [{ resident, unit }, now, enabled, visible, features] = await Promise.all([
    getSession(),
    getNow(),
    getEnabledModules(),
    getVisibleModules(),
    getEnabledFeatures(),
  ]);
  if (!visible.indicators) return { resident, enabled: enabled.indicators, loaded: null };
  const detail = can(resident, "indicators:detail");
  const viewer = {
    personId: resident.id,
    unitId: unit?.id ?? null,
    holderUnitIds: unit && isUnitHolder(resident.relation) ? [unit.id] : [],
  };
  const [indicators, mine, units] = await Promise.all([
    getIndicators(resident, now),
    getMyIndicators(viewer, now),
    detail ? getUnits() : [],
  ]);
  const data = { ...indicators, mine };
  const ctx: IndicatorContext = {
    actor: resident,
    now,
    locale: site.locale,
    timeZone: site.timeZone,
    months: indicatorMonths(now, site.timeZone),
    modules: visible,
    conciergeShift: features.conciergeShift,
    spotCount: site.parking.spots.length,
    dueHours: site.maintenance.dueHours,
    categories: site.maintenance.categories,
    unitLabels: new Map(units.map((unit) => [unit.id, unit.label])),
  };
  return { resident, enabled: true, loaded: { data, ctx } };
}
