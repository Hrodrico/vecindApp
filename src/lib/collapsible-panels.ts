/**
 * * Paneles que se contraen con un chevron y que este navegador recuerda cerrados (grupos de Administración,
 * * "Registrar ingreso" en Visitas, "Registrar encomienda", "Antes de reservar" en Estacionamientos): viven en `data-closed-panels` de <html> (ids separados por espacio, lo
 * * pone el script inicial antes de pintar) y en localStorage.
 */
export const PANEL_CLOSED_ATTRIBUTE = "data-closed-panels";
export const PANEL_CLOSED_STORAGE_KEY = "closed-panels";

/** Ids de los paneles. `CollapsiblePanel.module.css` los repite para ocultarlos antes de que cargue React. */
export const panelIds = {
  adminDaily: "dia-a-dia",
  adminSettings: "configuracion",
  adminPlan: "plan-almacenamiento",
  visitorEntry: "registrar-ingreso",
  parcelEntry: "registrar-encomienda",
  parkingNotices: "antes-de-reservar",
  logbookEntry: "anotar-en-el-libro",
  indicatorsMine: "indicadores-tu-vivienda",
  indicatorsParking: "indicadores-estacionamientos",
  indicatorsMaintenance: "indicadores-solicitudes",
  indicatorsVisitors: "indicadores-visitas",
  indicatorsLogbook: "indicadores-libro-avisos",
  indicatorsCommunity: "indicadores-comunidad",
  indicatorsBooth: "indicadores-caseta",
} as const;

export type PanelId = (typeof panelIds)[keyof typeof panelIds];

export function closedPanels(value: string | null): string[] {
  return (value ?? "").split(" ").filter(Boolean);
}

/** El valor nuevo del atributo al abrir o cerrar un panel; `null` si no queda ninguno cerrado. */
export function withPanel(value: string | null, id: PanelId, closed: boolean): string | null {
  const others = closedPanels(value).filter((panel) => panel !== id);
  const next = closed ? [...others, id] : others;
  return next.length > 0 ? next.join(" ") : null;
}

/** Aplica los paneles cerrados antes de pintar, así no se ven abiertos un instante al recargar. */
export const panelInitScript = `try{var a=localStorage.getItem("${PANEL_CLOSED_STORAGE_KEY}");if(a)document.documentElement.dataset.closedPanels=a}catch(_){}`;
