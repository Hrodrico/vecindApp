import { activeSite } from "@/sites";
import { isParcelOwner } from "@/lib/parcels";
import {
  canViewIndicator,
  canViewSnapshot,
  FAVORITES_FULL_MESSAGE,
  indicatorMonths,
  isFavoriteKey,
  MAX_INDICATOR_FAVORITES,
  monthOf,
  type IndicatorConciergeRow,
  type IndicatorMineMetric,
  type IndicatorMineRow,
} from "@/lib/indicators";
import { can } from "@/lib/roles";
import { demoIndicators } from "@/lib/store/demo-indicators";
import { shiftsOfMonth, totalsByConcierge } from "@/lib/concierge-shifts";
import type { IndicatorsStore } from "@/lib/store/types";
import { shiftRecords } from "./concierges";
import { store } from "./state";

/** Como indicator_concierges(): el último mes cerrado y el en curso, desde los mismos turnos que ve la administración. */
function conciergeHours(now: Date): IndicatorConciergeRow[] {
  const { timeZone } = activeSite.config;
  const { shiftTimes } = store.conciergeSettings;
  const records = shiftRecords();
  return indicatorMonths(now, timeZone, 2).flatMap((month) =>
    totalsByConcierge(shiftsOfMonth(records, month.slice(0, 7), timeZone), { shiftTimes, timeZone, now }).map(
      ({ conciergeId, name, shifts, minutes }) => ({ month, conciergeId, name, shifts, minutes }),
    ),
  );
}

/** Indicadores y favoritos. */
export const indicatorsStore: IndicatorsStore = {
  async getIndicators(actor, now) {
    const data = demoIndicators({
      now,
      timeZone: activeSite.config.timeZone,
      unitIds: store.units.map((unit) => unit.id),
      categories: activeSite.config.maintenance.categories.map((category) => category.id),
      concierges: conciergeHours(now),
    });
    // * Las mismas reglas que la base: can_view_indicator(), indicator_snapshot() e indicator_units().
    const detail = can(actor, "indicators:detail");
    return {
      rows: data.rows.filter((row) => canViewIndicator(actor, row.metric)),
      snapshot: canViewSnapshot(actor) ? data.snapshot : [],
      units: detail ? data.units : [],
      detailFrom: detail ? data.detailFrom : {},
      concierges: detail ? data.concierges : [],
    };
  },

  // * Como indicator_mine(): la vivienda activa y lo propio. En demo.ts no hay fecha de llegada a la vivienda.
  async getMyIndicators(viewer, now) {
    const timeZone = activeSite.config.timeZone;
    const months = indicatorMonths(now, timeZone, 2);
    const rows: IndicatorMineRow[] = [];
    const add = (metric: IndicatorMineMetric, at: string, value = 1) => {
      const month = monthOf(at, timeZone);
      if (!months.includes(month)) return;
      const row = rows.find((item) => item.month === month && item.metric === metric);
      if (row) row.value += value;
      else rows.push({ month, metric, value });
    };
    if (viewer.unitId) {
      for (const entry of store.visitorEntries) if (entry.unitId === viewer.unitId) add("unit.visits", entry.enteredAt);
      for (const reservation of store.reservations) {
        if (reservation.unitId !== viewer.unitId || reservation.cancelledAt) continue;
        add("unit.reservations", reservation.startsAt);
        add(
          "unit.parking_minutes",
          reservation.startsAt,
          Math.round((Date.parse(reservation.endsAt) - Date.parse(reservation.startsAt)) / 60_000),
        );
      }
    }
    const parcelViewer = { id: viewer.personId, holderUnitIds: viewer.holderUnitIds };
    for (const parcel of store.parcels.parcels)
      if (isParcelOwner(parcel, parcelViewer)) add("own.parcels", parcel.receivedAt);
    for (const request of store.maintenance.requests)
      if (request.reporterId === viewer.personId) add("own.requests", request.createdAt);
    return rows.toSorted((a, b) => a.month.localeCompare(b.month) || a.metric.localeCompare(b.metric));
  },

  async getIndicatorFavorites(personId) {
    return [...(store.indicatorFavorites[personId] ?? [])];
  },

  // * Como set_indicator_favorite(): sin repetir y hasta el máximo.
  async setIndicatorFavorite(personId, key, favorite) {
    if (!isFavoriteKey(key)) return { ok: false, message: "Ese indicador no existe." };
    const current = store.indicatorFavorites[personId] ?? [];
    if (!favorite) {
      store.indicatorFavorites[personId] = current.filter((item) => item !== key);
      return { ok: true };
    }
    if (current.includes(key)) return { ok: true };
    if (current.length >= MAX_INDICATOR_FAVORITES) return { ok: false, message: FAVORITES_FULL_MESSAGE };
    store.indicatorFavorites[personId] = [...current, key];
    return { ok: true };
  },
};
