/**
 * Contratos de los datos de la comunidad. Hoy vienen de un almacenamiento en memoria (modo demo);
 * mañana de la base de datos, sin cambiar estos tipos.
 */

export type ImageAsset = {
  /** Ruta en /public o URL absoluta (configurar remotePatterns si es remota). */
  src: string;
  alt: string;
  /** Vista previa mínima (data URL) que se muestra difuminada mientras carga la foto. */
  blurDataURL?: string;
};

/** Vivienda del condominio. Los límites (ej: reservas) se cuentan por vivienda, no por persona. */
export type Unit = {
  id: string;
  /** Nombre visible, ej: "Casa 12". */
  label: string;
};

/**
 * Perfil de un usuario. De menor a mayor alcance:
 * - resident: vecino.
 * - committee: comité (super usuario) de la comunidad.
 * - admin: administración del condominio.
 * - superadmin: quien mantiene la app; ve y puede hacer todo.
 * Qué puede hacer cada uno vive en lib/roles.ts.
 */
export type ResidentRole = "resident" | "committee" | "admin" | "superadmin";

export type Resident = {
  id: string;
  name: string;
  email: string;
  unitId: string;
  role: ResidentRole;
};

export type ParkingReservation = {
  id: string;
  spotId: string;
  unitId: string;
  /** Quién la hizo (puede haber varios residentes por vivienda). */
  residentId: string;
  /** ISO 8601 en UTC. */
  startsAt: string;
  /** ISO 8601 en UTC. */
  endsAt: string;
  createdAt: string;
  /** Si se canceló antes de empezar. Una reserva en curso que se libera solo adelanta su `endsAt`. */
  cancelledAt?: string;
};
