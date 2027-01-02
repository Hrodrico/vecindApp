import type { Actor } from "@/lib/roles";
import type { BreakdownItem } from "@/components/indicators/BreakdownBars";
import type { ChartPoint } from "@/components/indicators/MonthlyChart";
import type { ModuleKey } from "@/types/site";

export type IndicatorContext = {
  actor: Actor & { blocked?: boolean };
  now: Date;
  locale: string;
  timeZone: string;
  months: string[];
  modules: Record<ModuleKey, boolean>;
  /** El conserje de turno encendido: sin él, no hay acciones "sin identificar" que contar. */
  conciergeShift: boolean;
  spotCount: number;
  dueHours: Record<string, number>;
  categories: { id: string; label: string }[];
  unitLabels: Map<string, string>;
};

export type ChartView = { id: string; title: string; description?: string; points: ChartPoint[]; summary: string };
/** `id`: estable dentro del área, para los favoritos (el texto puede cambiar). */
export type StatView = { id: string; label: string; value: string; detail?: string };
export type BreakdownView = {
  id: string;
  title: string;
  description?: string;
  items: BreakdownItem[];
  /** Un reparto de pocas partes que suman un total va en un anillo; el resto, en barras. */
  donut?: { totalDisplay: string; totalLabel: string };
};
export type RankingView = {
  id: string;
  title: string;
  valueLabel: string;
  rows: { unitId: string; label: string; display: string }[];
  note?: string;
};
/** Las áreas de la página, en orden. */
export type SectionId =
  "tu-vivienda" | "estacionamientos" | "solicitudes" | "visitas" | "libro-avisos" | "comunidad" | "caseta";

export type SectionView = {
  id: SectionId;
  title: string;
  description: string;
  stats: StatView[];
  charts: ChartView[];
  breakdowns: BreakdownView[];
  rankings: RankingView[];
  /** Dónde ver el detalle. */
  link?: { href: string; label: string };
};
