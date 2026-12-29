import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import { can } from "@/lib/roles";
import {
  canViewSnapshot,
  INDICATOR_MONTHS,
  type IndicatorMetric,
  type IndicatorSnapshotMetric,
  type IndicatorMineMetric,
  type IndicatorUnitMetric,
} from "@/lib/indicators";
import { conciergeName } from "@/lib/concierges";
import type { IndicatorsStore } from "@/lib/store/types";

/** Indicadores y favoritos. */
export const indicatorsStore: IndicatorsStore = {
  async getIndicators(actor) {
    const supabase = await createSupabaseClient();
    const detail = can(actor, "indicators:detail");
    // * La base decide qué ve cada perfil; solo se evitan las consultas que de seguro vuelven vacías.
    const [rows, snapshot, units, detailFrom, concierges] = await Promise.all([
      supabase.rpc("indicators", { p_months: INDICATOR_MONTHS }),
      canViewSnapshot(actor) ? supabase.rpc("indicator_snapshot") : Promise.resolve({ data: [], error: null }),
      detail
        ? supabase.rpc("indicator_units", { p_months: INDICATOR_MONTHS })
        : Promise.resolve({ data: [], error: null }),
      detail ? supabase.rpc("indicator_detail_from") : Promise.resolve({ data: [], error: null }),
      detail ? supabase.rpc("indicator_concierges") : Promise.resolve({ data: [], error: null }),
    ]);
    for (const result of [rows, snapshot, units, detailFrom, concierges])
      if (result.error) fail("leer los indicadores", result.error);
    return {
      rows: (rows.data ?? []).map((row) => ({
        month: row.month,
        metric: row.metric as IndicatorMetric,
        dimension: row.dimension,
        value: Number(row.value),
      })),
      snapshot: (snapshot.data ?? []).map((row) => ({
        metric: row.metric as IndicatorSnapshotMetric,
        dimension: row.dimension,
        value: Number(row.value),
      })),
      units: (units.data ?? []).map((row) => ({
        month: row.month,
        unitId: row.unit_id,
        metric: row.metric as IndicatorUnitMetric,
        value: Number(row.value),
      })),
      detailFrom: Object.fromEntries((detailFrom.data ?? []).map((row) => [row.area, row.from_month])),
      concierges: (concierges.data ?? []).map((row) => ({
        month: row.month,
        conciergeId: row.concierge_id,
        name: conciergeName({ firstName: row.first_name, lastName: row.last_name }),
        shifts: row.shifts,
        minutes: row.minutes,
      })),
    };
  },

  async getMyIndicators(viewer) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("indicator_mine", viewer.unitId ? { p_unit_id: viewer.unitId } : {});
    if (error) fail("leer los indicadores de tu vivienda", error);
    return (data ?? []).map((row) => ({
      month: row.month,
      metric: row.metric as IndicatorMineMetric,
      value: Number(row.value),
    }));
  },

  async getIndicatorFavorites() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("indicator_favorites").select("key").order("created_at");
    if (error) fail("leer tus indicadores favoritos", error);
    return (data ?? []).map((row) => row.key);
  },

  async setIndicatorFavorite(_personId, key, favorite) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_indicator_favorite", { p_key: key, p_favorite: favorite });
    // * P0001: ya tiene el máximo; 22023: una clave que no existe. La base explica el motivo.
    if (error && (error.code === "P0001" || error.code === "22023")) return { ok: false, message: error.message };
    return error ? changeError("guardar tus favoritos", error) : { ok: true };
  },
};
