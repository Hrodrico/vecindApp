/**
 * * Grupos de Administración que la persona dejó cerrados en este navegador: viven en `data-admin-closed`
 * * de <html> (ids separados por espacio, lo pone el script inicial antes de pintar) y en localStorage.
 */
export const ADMIN_CLOSED_ATTRIBUTE = "data-admin-closed";
export const ADMIN_CLOSED_STORAGE_KEY = "admin-closed-groups";

/** Ids de los grupos. `AdminGroup.module.css` los repite para ocultarlos antes de que cargue React. */
export const adminGroupIds = { daily: "dia-a-dia", settings: "configuracion" } as const;

export type AdminGroupId = (typeof adminGroupIds)[keyof typeof adminGroupIds];

export function closedAdminGroups(value: string | null): string[] {
  return (value ?? "").split(" ").filter(Boolean);
}

/** El valor nuevo del atributo al abrir o cerrar un grupo; `null` si no queda ninguno cerrado. */
export function withAdminGroup(value: string | null, id: AdminGroupId, closed: boolean): string | null {
  const others = closedAdminGroups(value).filter((group) => group !== id);
  const next = closed ? [...others, id] : others;
  return next.length > 0 ? next.join(" ") : null;
}

/** Aplica los grupos cerrados antes de pintar, así no se ven abiertos un instante al recargar. */
export const adminInitScript = `try{var a=localStorage.getItem("${ADMIN_CLOSED_STORAGE_KEY}");if(a)document.documentElement.dataset.adminClosed=a}catch(_){}`;
