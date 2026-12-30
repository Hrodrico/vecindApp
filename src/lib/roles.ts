import type { Resident, ResidentRole } from "@/types/content";
import type { FeatureKey } from "@/types/site";

/** Acciones que dependen del perfil. Al sumar módulos (muro, eventos) se agregan aquí. */
export type Permission =
  | "admin:open"
  | "announcements:manage"
  | "announcements:publish"
  | "announcements:readers"
  | "announcements:templates"
  | "audit:view"
  | "certificates:manage"
  | "cloud:view"
  | "committee:manage"
  | "directory:manage"
  | "downtime:manage"
  | "frequent-visitors:review"
  | "indicators:detail"
  | "logbook:answer"
  | "logbook:phrases"
  | "logbook:view"
  | "logbook:write"
  | "maintenance:manage"
  | "modules:manage"
  | "parcels:manage"
  | "parcels:settings"
  | "parking:view-all"
  | "people:block"
  | "plan:manage"
  | "pets:contact"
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

// * El super administrador no aparece: tiene todos los permisos por definición. El comité tampoco: los suyos los
// * enciende la administración (`committeePermissions`).
const grants: Record<Permission, ResidentRole[]> = {
  // * Entrar a Administración: cada perfil ve ahí solo lo suyo.
  "admin:open": ["admin"],
  // * Avisos: publicarlos (el canal de la caseta y la administración con la comunidad), corregir o borrar los de
  // * cualquiera, y ver qué vecinos leyeron cada uno (los demás ven solo el número de viviendas).
  "announcements:publish": ["concierge", "admin"],
  "announcements:manage": ["admin"],
  "announcements:readers": [],
  // * Escribir los avisos rápidos: lo que la caseta publica una y otra vez (el comité habilitado solo los usa).
  "announcements:templates": ["concierge", "admin"],
  // * Quiénes son los responsables del comité y qué pueden hacer.
  "committee:manage": ["admin"],
  // * Módulos contratados por el condominio: quien mantiene la app.
  "plan:manage": [],
  // * Auditoría (quién creó, cambió o borró qué, con datos personales): solo el super administrador.
  "audit:view": [],
  // * Espacio usado en la nube (base y fotos frente al plan): quien mantiene la app.
  "cloud:view": [],
  // * Modo mantención de la app (programarla, encenderla y apagarla): quien mantiene la app.
  "downtime:manage": [],
  // * Directorio de Comunidad completo (contactos, correos, enlaces, cuenta bancaria) y decidir si el comité
  // * edita lo simple (teléfonos, cargos): solo la administración.
  "directory:manage": ["admin"],
  "certificates:manage": ["admin"],
  // * Visitas frecuentes: aprobar o rechazar las que pide cada vivienda, cargarlas directo y fijar el límite.
  // * El comité no ve el libro (datos de personas externas).
  "frequent-visitors:review": ["admin"],
  // * Mantención: tomar, resolver o descartar solicitudes, anotar responsable, proveedor y costo.
  "maintenance:manage": ["admin"],
  "modules:manage": ["admin"],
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
  // * Celulares de los titulares para llamarlos por su mascota. El comité no: avisa por la app.
  "pets:contact": ["concierge", "admin"],
  // * Reportar perdida o encontrada la mascota de cualquier vivienda (ej: la vecina llama a la caseta o le avisa
  // * al comité), y avisar a su casa (anda suelta, dejó fecas…).
  "pets:report-any": ["concierge", "admin"],
  // * Ver el censo completo: la caseta (reconocer una mascota que anda suelta), la administración y el comité.
  "pets:view-all": ["concierge", "admin"],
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
  // * Libro de novedades: lo escribe la caseta y lo leen la administración y los responsables del comité habilitados,
  // * que responden y cierran los reclamos. Las frases rápidas las escriben la caseta y la administración.
  "logbook:write": ["concierge"],
  "logbook:view": ["concierge", "admin"],
  "logbook:answer": ["admin"],
  "logbook:phrases": ["concierge", "admin"],
  // * Indicadores por vivienda (quién usa más los estacionamientos, recibe más encomiendas…): solo la administración.
  // * ! La base repite la regla en indicator_units().
  "indicators:detail": ["admin"],
  // * Registrar ingresos y salidas de visitas y ver las de todas las viviendas.
  "visitors:manage": ["concierge", "admin"],
  // * Publicar en el muro y manejar sus etiquetas y el próximo evento.
  "wall:publish": ["events", "admin"],
  // * Borrar publicaciones y comentarios de otros (ej: si son ofensivos).
  "wall:moderate": ["admin"],
};

/** Interruptores que dan permisos al comité, en el orden en que se muestran en Administración → Comité. */
export const committeeFeatures = [
  "committeeModules",
  "committeeWall",
  "committeeMaintenance",
  "committeePets",
  "committeeAnnouncements",
  "committeeLogbook",
  "communityCommitteeEdits",
  "committeeVehicles",
  "conciergeCommitteeManage",
] as const satisfies readonly FeatureKey[];
export type CommitteeFeature = (typeof committeeFeatures)[number];

/**
 * Qué permiso da cada interruptor. Los demás (directorio, patentes, conserjes) dan solo una parte: los revisan
 * `directoryAccess()`, `canManagePlates()` y `canManageConcierges()` con `committeeCan()`.
 * ! La base repite la regla en committee_can() y en las funciones que la usan.
 */
const committeePermissions: Partial<Record<Permission, readonly CommitteeFeature[]>> = {
  "admin:open": ["committeeModules", "communityCommitteeEdits", "committeeVehicles", "conciergeCommitteeManage"],
  "modules:manage": ["committeeModules"],
  "wall:publish": ["committeeWall"],
  "wall:moderate": ["committeeWall"],
  "maintenance:manage": ["committeeMaintenance"],
  "pets:view-all": ["committeePets"],
  "pets:report-any": ["committeePets"],
  "announcements:publish": ["committeeAnnouncements"],
  "logbook:view": ["committeeLogbook"],
  "logbook:answer": ["committeeLogbook"],
};

/** Quien actúa: su perfil y, si es del comité, lo que la administración le habilitó. */
export type Actor = Pick<Resident, "role" | "committeeGrants">;

/** Un responsable del comité con ese interruptor encendido. */
export function committeeCan(actor: Actor, feature: CommitteeFeature): boolean {
  return actor.role === "committee" && Boolean(actor.committeeGrants?.includes(feature));
}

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
 * Lo mismo con la passkey: en el equipo de la caseta entraría cualquiera con la huella de un solo conserje. La base
 * tampoco acepta esa sesión (session_verified()). Cada conserje usa su propia huella para identificarse en el turno
 * (lib/concierge-passkeys.ts), no para entrar a la cuenta.
 */
export function canUsePasskey(role: ResidentRole): boolean {
  return role !== "concierge";
}

/** Recibe a la persona y no solo su perfil: en el comité, los permisos dependen de si es responsable. */
export function can(actor: Actor, permission: Permission): boolean {
  if (actor.role === "superadmin" || grants[permission].includes(actor.role)) return true;
  return (committeePermissions[permission] ?? []).some((feature) => committeeCan(actor, feature));
}

export function isRole(value: string | undefined): value is ResidentRole {
  return roles.includes(value as ResidentRole);
}
