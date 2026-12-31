import type { FrequentMatchable } from "@/lib/frequent-visitors";
import type { FieldErrors, VisitorPhoneMode } from "@/lib/visitors";
import type { ExpectedPass } from "./PassNotice";

export type Option = { value: string; label: string };

/** Visita frecuente aprobada (libro de conserjería), para avisar que entra sin anunciarse. */
export type FrequentEntryOption = FrequentMatchable & {
  /** Ej: "Ana Pérez · Familiar". */
  label: string;
};

/** Estacionamiento de visitas y su estado ahora, para elegir uno disponible. */
export type SpotOption = {
  value: string;
  label: string;
  /** Viviendas con una reserva de este estacionamiento en curso o por empezar: la visita la puede usar. */
  reservedFor: string[];
  /** Si está ocupado ahora: hasta qué hora, ej: "18:00". */
  busyUntil?: string;
  /** Ocupado por una visita pasada de plazo (sigue ahí hasta que se registre su salida). */
  overstayed?: boolean;
  /** Para personas con discapacidad: solo se avisa, la caseta lo puede elegir igual. */
  accessible?: boolean;
};

export type VisitorFormState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: FieldErrors }
  /** `entryId`: el ingreso registrado; cambia en cada éxito y limpia el formulario. */
  | { status: "success"; message: string; entryId: string };

/** Datos de una visita que ya vino (por patente o RUT), para completar el formulario. */
export type KnownVisitor = {
  kind: string;
  /** Vivienda de su último ingreso: se sugiere (una visita frecuente suele ir a la misma). */
  unitId: string;
  firstName: string;
  lastName: string;
  /** RUT con puntos, o el documento si es extranjera (`foreignDocument`). */
  rut: string;
  foreignDocument: boolean;
  phone: string;
  plate: string;
  /** De qué empresa vino, si era un servicio. */
  company?: string;
  /** Ej: "Hoy, 10:15". */
  lastVisit: string;
};

/** Busca una visita autorizada para hoy: por el id de su QR, su documento o su patente. */
export type PassQuery = { id: string } | { rut: string } | { foreignId: string } | { plate: string };
/** Con un QR que no sirve, por qué; por documento o patente, null si no hay ninguna. */
export type PassLookup = { ok: true; pass: ExpectedPass } | { ok: false; message: string } | null;

export type VisitorEntryFormProps = {
  units: Option[];
  /**
   * `countsTowardLimit`: si su ocupación sin reserva cuenta para el límite de la vivienda.
   * `allowsUnidentified`: si se puede registrar sin nombre ni documento cuando hay apuro.
   * `asksCompany`: si puede venir de una empresa (un servicio).
   */
  kinds: (Option & {
    hint: string;
    countsTowardLimit: boolean;
    allowsUnidentified: boolean;
    asksCompany?: boolean;
  })[];
  /** Dónde deja el vehículo. "visitor_spot" pide el estacionamiento; "none" no pide patente. */
  parkingOptions: Option[];
  spots: SpotOption[];
  /** Reservas vigentes de cada vivienda que cuentan para el límite (por id). */
  unitLoads: Record<string, number>;
  /** Límite de reservas vigentes por vivienda: pasado, se advierte pero la visita entra igual. */
  maxPerUnit: number;
  /** Escanear el QR de la cédula (sección encendida en Administración). */
  idScan: boolean;
  /** Server Action que recibe los campos del formulario. */
  action: (state: VisitorFormState, formData: FormData) => Promise<VisitorFormState>;
  /** Busca el último ingreso con esa patente, ese RUT o ese documento extranjero. */
  findAction: (query: { plate?: string; rut?: string; foreignId?: string }) => Promise<KnownVisitor | null>;
  /** Teléfono de la visita: no se pregunta, opcional u obligatorio (`config.visitors.phone`). */
  phone?: VisitorPhoneMode;
  /** El condominio usa citófono para llamar a quien no tiene celular. */
  intercom?: boolean;
  /** Libro de visitas frecuentes (solo las aprobadas): avisa si quien llega entra sin anunciarse. */
  frequentVisitors?: FrequentEntryOption[];
  /** Acceso previo (sección encendida): las esperadas hoy y cómo buscar una que se autorizó recién. */
  passes?: { expected: ExpectedPass[]; findAction: (query: PassQuery) => Promise<PassLookup> };
  /** Visitas anteriores de una vivienda, para encontrarlas por el nombre si la caseta se acuerda de ellas. */
  unitVisitorsAction?: (unitId: string) => Promise<KnownVisitor[]>;
};
