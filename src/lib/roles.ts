import type { ResidentRole } from "@/types/content";

/** Acciones que dependen del perfil. Al sumar módulos (muro, eventos) se agregan aquí. */
export type Permission = "modules:manage";

/** Perfiles en orden de alcance, para listarlos (ej: selector del modo demo). */
export const roles: ResidentRole[] = ["resident", "committee", "admin", "superadmin"];

export const roleLabels: Record<ResidentRole, string> = {
  resident: "Vecino",
  committee: "Comité",
  admin: "Administración",
  superadmin: "Super administrador",
};

// * El super administrador no aparece: tiene todos los permisos por definición.
const grants: Record<Permission, ResidentRole[]> = {
  "modules:manage": ["committee", "admin"],
};

export function can(role: ResidentRole, permission: Permission): boolean {
  return role === "superadmin" || grants[permission].includes(role);
}

export function isRole(value: string | undefined): value is ResidentRole {
  return roles.includes(value as ResidentRole);
}
