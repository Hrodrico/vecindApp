import type { ResidentRole } from "@/types/content";

/** Acciones que dependen del perfil. Al sumar módulos (muro, eventos) se agregan aquí. */
export type Permission =
  | "audit:view"
  | "cloud:view"
  | "directory:manage"
  | "frequent-visitors:review"
  | "maintenance:manage"
  | "modules:manage"
  | "parcels:manage"
  | "parcels:settings"
  | "parking:view-all"
  | "people:block"
  | "pets:manage-any"
  | "pets:report-any"
  | "pets:view-all"
  | "parking:cancel-any"
  | "parking:work-permits"
  | "residents:manage"
  | "retention:manage"
  | "security:manage"
  | "staff:manage"
  | "visitors:manage"
  | "wall:publish"
  | "wall:moderate";

/** Perfiles en orden de alcance, para listarlos (ej: selector del modo demo). */
export const roles: ResidentRole[] = ["resident", "committee", "events", "concierge", "admin", "superadmin"];

export const roleLabels: Record<ResidentRole, string> = {
  resident: "Vecino",
  committee: "Comité",
  events: "Encargado de eventos",
  concierge: "Conserjería",
  admin: "Administración",
  superadmin: "Super administrador",
};

// * El super administrador no aparece: tiene todos los permisos por definición.
const grants: Record<Permission, ResidentRole[]> = {
  // * Auditoría (quién creó, cambió o borró qué, con datos personales): solo el super administrador.
  "audit:view": [],
  // * Espacio usado en la nube (base y fotos frente al plan): quien mantiene la app.
  "cloud:view": [],
  // * Directorio de Comunidad completo (contactos, correos, enlaces, cuenta bancaria) y decidir si el comité
  // * edita lo simple (teléfonos, cargos): solo la administración.
  "directory:manage": ["admin"],
  // * Visitas frecuentes: aprobar o rechazar las que pide cada vivienda, cargarlas directo y fijar el límite.
  // * El comité no ve el libro (datos de personas externas).
  "frequent-visitors:review": ["admin"],
  // * Mantención: tomar, resolver o descartar solicitudes, anotar responsable, proveedor y costo.
  "maintenance:manage": ["committee", "admin"],
  "modules:manage": ["committee", "admin"],
  // * Encomiendas: registrar las que llegan, entregarlas, corregirlas y verlas todas. El comité no: ve solo las suyas.
  "parcels:manage": ["concierge", "admin"],
  // * Días sin retirar antes del recordatorio.
  "parcels:settings": ["admin"],
  // * Ocupación de estacionamientos: quién reservó cada uno (nombres y viviendas). Solo personal del condominio.
  "parking:view-all": ["concierge", "admin"],
  // * Bloquear a un vecino conflictivo (ej: alguien del comité): solo el super administrador, porque el conflicto
  // * puede ser con la administración o el comité. Nadie más sabe quién está bloqueado.
  "people:block": [],
  // * Censo de mascotas: registrar, editar o dar de baja las de cualquier vivienda (ej: la vecina no usa la app).
  "pets:manage-any": ["admin"],
  // * Reportar perdida o encontrada la mascota de cualquier vivienda (ej: la vecina llama a la caseta o le avisa
  // * al comité).
  "pets:report-any": ["concierge", "committee", "admin"],
  // * Ver el censo completo: la caseta (reconocer una mascota que anda suelta), la administración y el comité.
  "pets:view-all": ["concierge", "committee", "admin"],
  // * Cancelar o liberar la reserva de cualquier vivienda (ej: la visita no vino o el residente llamó).
  "parking:cancel-any": ["concierge", "admin"],
  // * Permisos por obra de cualquier vivienda: darlos, extenderlos y anularlos. La caseta solo los ve.
  "parking:work-permits": ["admin"],
  // * Mantención de vecinos: personas, viviendas, perfiles de vecinos y patentes (datos personales: solo administración).
  "residents:manage": ["admin"],
  // * Plazos de conservación de los datos personales: la administración (y el super administrador, por si la
  // * base se llena o la administración no los define).
  "retention:manage": ["admin"],
  // * Encender o apagar el ingreso con passkey y la app de códigos: solo el super administrador.
  "security:manage": [],
  // * Sección Personal: cuentas de conserjería y administración, y cuándo ingresó cada una y el comité.
  "staff:manage": [],
  // * Registrar ingresos y salidas de visitas y ver las de todas las viviendas.
  "visitors:manage": ["concierge", "admin"],
  // * Publicar en el muro y manejar sus etiquetas y el próximo evento.
  "wall:publish": ["committee", "events", "admin"],
  // * Borrar publicaciones y comentarios de otros (ej: si son ofensivos).
  "wall:moderate": ["committee", "admin"],
};

/** Perfiles que viven en el condominio: siempre tienen vivienda. */
const unitRoles: ResidentRole[] = ["resident", "committee", "events"];

/** Personal del condominio: nunca tiene vivienda. El super administrador puede tenerla o no. */
const staffRoles: ResidentRole[] = ["concierge", "admin"];

export function requiresUnit(role: ResidentRole): boolean {
  return unitRoles.includes(role);
}

export function isStaff(role: ResidentRole): boolean {
  return staffRoles.includes(role);
}

/**
 * La app de códigos va en el celular de una persona: conserjería no la usa, porque su cuenta es el correo
 * compartido de la caseta y el código quedaría en el celular de un solo conserje.
 */
export function canUseTotp(role: ResidentRole): boolean {
  return role !== "concierge";
}

/**
 * Lo mismo con la passkey: en el equipo de la caseta entraría cualquiera con la huella de un solo conserje.
 * TODO Fase 2 del conserje de turno: la huella de cada conserje en vez del PIN.
 */
export function canUsePasskey(role: ResidentRole): boolean {
  return role !== "concierge";
}

export function can(role: ResidentRole, permission: Permission): boolean {
  return role === "superadmin" || grants[permission].includes(role);
}

export function isRole(value: string | undefined): value is ResidentRole {
  return roles.includes(value as ResidentRole);
}
