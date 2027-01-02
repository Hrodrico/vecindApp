import { z } from "zod";
import { normalizeEmail } from "@/lib/contact";
import { monthsLabel } from "@/lib/retention";
import type { PrivacyContact, Resident, RetentionKey, RetentionSettings } from "@/types/content";
import type { FeatureKey, ModuleKey } from "@/types/site";

/**
 * * Aviso de privacidad (Ley 21.719): qué datos se guardan, para qué, cuánto tiempo, quién los ve y cómo ejercer los
 * * derechos. Cada persona lo lee una vez al entrar; si el texto cambia de fondo, se sube la versión y todos lo
 * * vuelven a ver. La base lo guarda en `privacy_notice_reads`.
 * ! La base legal no es el consentimiento: administrar el condominio y su seguridad. La casilla al entrar es una
 * ! declaración de haberlo leído y entendido, no una aceptación.
 */
export const PRIVACY_NOTICE_VERSION = "2027-01-03";

/** Casilla "Declaro haber leído y entendido…" que habilita "Entendido"; la Server Action la vuelve a exigir. */
export const PRIVACY_ACKNOWLEDGE_FIELD = "acknowledged";

export const PRIVACY_PATH = "/privacidad";
export const PRIVACY_POSTER_PATH = "/privacidad/cartel";
/** Pantalla que muestra el resumen al entrar, antes de la app (como el código de la app de códigos). */
export const PRIVACY_NOTICE_PATH = "/ingresar/privacidad";

/** La cuenta compartida de la caseta no es una persona: no lee el aviso por nadie. */
export function mustReadPrivacyNotice(resident: Pick<Resident, "role" | "privacyNoticeRead">): boolean {
  return resident.role !== "concierge" && resident.privacyNoticeRead !== PRIVACY_NOTICE_VERSION;
}

/** Cuánto dura un dato: un plazo de conservación o un texto fijo. */
type Duration = { retention: RetentionKey; text: (months: string) => string } | { text: string };

/** Una finalidad: qué datos, para qué, quién los ve y cuánto duran. Como una tarjeta del aviso. */
export type PrivacyPurpose = {
  id: string;
  title: string;
  /** Módulo o sección que la usa: sin contratarlo, la finalidad no se muestra. Sin ninguno, siempre. */
  module?: ModuleKey;
  feature?: FeatureKey;
  data: string[];
  purpose: string;
  who: string;
  durations: Duration[];
};

export const privacyPurposes: PrivacyPurpose[] = [
  {
    id: "cuenta",
    title: "Tu cuenta y tu vivienda",
    data: ["Nombre completo", "RUT o documento", "Correo", "Celular", "Vivienda y relación con ella", "Patentes"],
    purpose:
      "Identificarte, darte acceso a la app con un código a tu correo, avisarte de lo que te corresponde y que la caseta sepa a quién avisar y qué vehículos entran.",
    who: "La administración ve todo. La conserjería, tu nombre, tu celular y tus patentes. Los demás vecinos solo ven tu nombre corto donde tú participas (el muro, por ejemplo), nunca tu RUT, correo ni celular. Si eres del comité, el directorio muestra tu nombre corto, tu cargo y tu vivienda, y tu celular solo si tú lo eliges en Mi Perfil.",
    durations: [
      { text: "Mientras vivas en el condominio." },
      {
        retention: "inactivePeople",
        text: (months) => `Al dejar el condominio, ${months} más; luego se borran tu cuenta y tus datos.`,
      },
    ],
  },
  {
    id: "ingreso",
    title: "Tu ingreso a la app",
    data: ["Fecha y hora de tu último ingreso"],
    purpose:
      "Saber si las cuentas del equipo y del comité ya entran a la app, para ayudar a quien no ha podido ingresar.",
    who: "Solo quien mantiene la app, y solo del equipo y del comité. Nadie ve los ingresos de los vecinos.",
    durations: [{ text: "Se guarda solo el último: cada ingreso reemplaza al anterior, mientras tengas tu cuenta." }],
  },
  {
    id: "visitas",
    title: "Visitas",
    module: "visitors",
    data: [
      "Nombre",
      "RUT o documento",
      "Teléfono",
      "Patente",
      "Vivienda que visita",
      "Hora de entrada y salida",
      "Visitas frecuentes",
    ],
    purpose:
      "Controlar quién entra al condominio, por su seguridad y la de todos. El escáner de la cédula lee el texto en el celular de la caseta: la imagen no se guarda.",
    who: "La conserjería y la administración. Cada vivienda ve las visitas que recibió, sin su RUT.",
    durations: [
      { retention: "visitors", text: (months) => `Registro de ingresos: ${months}.` },
      {
        retention: "frequentVisitors",
        text: (months) =>
          `Visitas frecuentes: mientras la vivienda las mantenga; rechazadas o dadas de baja, ${months}.`,
      },
    ],
  },
  {
    id: "estacionamientos",
    title: "Estacionamientos",
    module: "parking",
    data: ["Vivienda", "Quién reservó", "Estacionamiento y horario"],
    purpose: "Repartir los estacionamientos de visitas según las reglas del condominio.",
    who: "Tu vivienda y el personal. Los demás vecinos solo ven los horarios ocupados, nunca de quién son.",
    durations: [
      {
        retention: "reservations",
        text: (months) => `${months}; después queda solo el resumen de uso por vivienda y mes.`,
      },
    ],
  },
  {
    id: "encomiendas",
    title: "Encomiendas",
    module: "parcels",
    data: ["Destinatario", "Quién la retiró", "Foto del paquete", "Persona autorizada (nombre y documento)"],
    purpose: "Recibir tus encomiendas en la caseta, avisarte y entregarlas a quien corresponde.",
    who: "Solo el destinatario (no el resto de su casa), la conserjería y la administración.",
    durations: [{ retention: "parcels", text: (months) => `Entregadas o cerradas: ${months}.` }],
  },
  {
    id: "solicitudes",
    title: "Solicitudes de mantención",
    module: "maintenance",
    data: ["Quién la reportó", "Detalle y fotos", "Preguntas y respuestas"],
    purpose: "Resolver los problemas del condominio y avisarte de su avance.",
    who: "Quién la reportó solo lo ven el comité y la administración. Las de espacios comunes las ve todo el condominio, sin ese nombre.",
    durations: [
      { text: "La solicitud y su historial se conservan." },
      { retention: "maintenancePhotos", text: (months) => `Fotos: ${months} desde que se cierra.` },
    ],
  },
  {
    id: "certificados",
    title: "Certificados de residencia",
    module: "maintenance",
    feature: "residenceCertificatePdf",
    data: ["Nombre y RUT de las personas del certificado", "Vivienda", "Motivo", "Quién lo descargó"],
    purpose:
      "Emitir el certificado en PDF y que quien lo recibe pueda verificarlo con su código QR. La verificación muestra solo los nombres, la vivienda y las fechas, nunca el RUT.",
    who: "La administración, que recibe un aviso de cada uno, y las personas de tu vivienda, que lo pueden descargar otra vez mientras esté vigente.",
    durations: [{ retention: "certificates", text: (months) => `${months} desde que vence.` }],
  },
  {
    id: "muro",
    title: "Muro",
    module: "wall",
    data: ["Nombre corto", "Publicaciones y fotos", "Comentarios y me gusta"],
    purpose: "Compartir noticias y actividades de la comunidad. Lo que publicas o comentas, lo decides tú.",
    who: "Todo el condominio.",
    durations: [{ text: "Hasta que su autor o la moderación lo borren." }],
  },
  {
    id: "mascotas",
    title: "Censo de mascotas",
    module: "pets",
    data: [
      "Ficha y fotos de la mascota",
      "Vivienda",
      "Chip",
      "Celular de quien reporta una perdida",
      "Avisos a tu casa por tu mascota y quién respondió",
      "Solicitud de baja de una mascota registrada por la administración: quién la pidió, el motivo y la respuesta",
      "Lo que avisas de una mascota suelta: lugar y foto",
    ],
    purpose:
      "Saber qué mascotas viven en el condominio, ayudar a encontrar las que se pierden y avisarte si la tuya anda suelta o pasó algo con ella.",
    who: "Tu vivienda, la conserjería, el comité y la administración. Una mascota perdida la ve todo el condominio hasta que aparece. Un aviso a tu casa no lo ven los demás vecinos; los anteriores, solo la administración. Si avisas de una mascota suelta, ni la conserjería ni la otra casa ven tu nombre: queda solo en la auditoría, que lee el super administrador por si alguien avisa en falso.",
    durations: [
      { text: "Mientras viva en el condominio." },
      { retention: "pets", text: (months) => `Dada de baja: ${months}.` },
      {
        retention: "pets",
        text: (months) => `Avisos a tu casa y solicitudes de baja: ${months} desde que se cierran.`,
      },
      { text: "Lo que avisas de una mascota suelta: cerca de un mes, y la foto hasta la limpieza mensual siguiente." },
    ],
  },
  {
    id: "avisos",
    title: "Avisos",
    module: "announcements",
    data: ["Quién leyó cada aviso"],
    purpose: "Saber cuántas viviendas leyeron un aviso de la conserjería o la administración.",
    who: "Quien publica ve cuántas viviendas lo leyeron, no quiénes.",
    durations: [{ retention: "announcements", text: (months) => `${months} desde el último día en que se mostró.` }],
  },
  {
    id: "libro",
    title: "Libro de novedades",
    module: "logbook",
    data: ["Lo que pasa en cada turno", "Vivienda de un reclamo", "Fotos"],
    purpose: "Dejar constancia de lo que ocurre en la caseta y responder los reclamos.",
    who: "La conserjería, la administración y los responsables del comité, si la administración lo habilita. Nunca los vecinos.",
    durations: [{ retention: "logbook", text: (months) => `${months}.` }],
  },
  {
    id: "conserjes",
    title: "Personal de la caseta",
    feature: "conciergeShift",
    data: ["Nombre", "RUT", "Foto", "PIN (cifrado)", "Turnos"],
    purpose:
      "Saber qué conserje registró cada visita o encomienda y ver qué turnos cubrió cada uno y cuántas horas hizo en el mes. Si la administración lo enciende, también que los vecinos sepan quién los atiende. La huella queda en el celular de cada conserje: la app nunca la recibe.",
    who: "La administración y la conserjería. Las horas y los turnos de cada conserje, solo la administración. Los vecinos, si la administración lo enciende: el primer nombre y la foto de quien está de turno y de quienes trabajaron ese día, y hasta qué hora está. Si la administración presenta a un conserje en un aviso, los vecinos ven también su apellido, en una ficha con su foto y, si es un reemplazo, qué días y en qué turno. Nunca el RUT ni los turnos de otros días.",
    durations: [
      { retention: "audit", text: (months) => `Turnos: ${months}.` },
      { retention: "inactivePeople", text: (months) => `Conserjes dados de baja o rechazados: ${months}.` },
      { retention: "announcements", text: (months) => `Avisos que presentan a un conserje: ${months}.` },
    ],
  },
  {
    id: "indicadores",
    title: "Indicadores",
    module: "indicators",
    data: ["Viviendas que ingresan a la app cada mes"],
    purpose:
      "Medir cuántas viviendas usan la app y cómo funciona el condominio mes a mes (reservas, solicitudes, visitas y encomiendas).",
    who: "Nadie ve qué vivienda ingresó: solo el total del condominio. La administración ve además qué viviendas usan más los estacionamientos, las visitas y las encomiendas, calculado desde esos mismos datos y con sus plazos. En “Tu vivienda”, cada persona ve solo lo suyo del mes: las visitas y reservas de su vivienda desde que vive ahí, y sus encomiendas y solicitudes; nadie más lo ve.",
    durations: [
      { text: "Viviendas que ingresan: el mes en curso y el anterior; después queda solo el total del condominio." },
      { text: "Los totales del condominio por mes, que no identifican a nadie, se conservan." },
    ],
  },
  {
    id: "registro",
    title: "Registro de cambios y avisos",
    data: ["Quién creó, cambió o borró cada dato", "Notificaciones de la campana"],
    purpose: "Resolver reclamos y revisar qué pasó si algo sale mal, y avisarte de lo que te corresponde.",
    who: "El registro de cambios, solo quien mantiene la app. Tus notificaciones, solo tú.",
    durations: [
      { retention: "audit", text: (months) => `Registro de cambios: ${months}.` },
      { retention: "notifications", text: (months) => `Notificaciones: ${months}.` },
    ],
  },
];

/** Las finalidades de lo que el condominio contrató, con sus plazos escritos. */
export function privacyPurposeViews(
  contracted: { modules: Partial<Record<ModuleKey, boolean>>; features: Partial<Record<FeatureKey, boolean>> },
  retention: RetentionSettings,
) {
  return privacyPurposes
    .filter(
      (item) =>
        (!item.module || contracted.modules[item.module]) && (!item.feature || contracted.features[item.feature]),
    )
    .map(({ durations, ...item }) => ({
      ...item,
      durations: durations.map((duration) =>
        "retention" in duration ? duration.text(monthsLabel(retention[duration.retention])) : duration.text,
      ),
    }));
}

/** Proveedores que guardan o procesan los datos por encargo de la comunidad. */
export const privacyProviders = [
  { name: "Supabase", role: "Base de datos, fotos y el ingreso con el código." },
  { name: "Vercel", role: "Aloja la app y mide sus visitas de forma anónima, sin cookies ni datos personales." },
  { name: "Servicio de correo", role: "Envía el código de ingreso y los avisos por correo." },
  {
    name: "GitHub",
    role: "Guarda la copia de seguridad mensual de la base de datos, las fotos y los documentos, cifrada.",
  },
];

/** Derechos que da la ley, con lo que significa cada uno. */
export const privacyRights = [
  { name: "Acceso", description: "saber qué datos tuyos guardamos." },
  { name: "Rectificación", description: "corregir los que estén mal." },
  { name: "Supresión", description: "pedir que se borren los que ya no hacen falta." },
  { name: "Oposición", description: "oponerte a un uso en particular." },
  { name: "Portabilidad", description: "recibir tus datos en un formato que puedas llevar a otro lado." },
  { name: "Bloqueo", description: "que se suspenda su uso mientras se revisa tu solicitud." },
];

/** "la Comunidad Condominio X" si la administración no lo completó: la comunidad es siempre la responsable. */
export function controllerLabel(contact: PrivacyContact, communityName: string): string {
  return contact.controllerName ?? `la comunidad de copropietarios de ${communityName}`;
}

export const MAX_CONTROLLER_NAME = 120;

const contactSchema = z.object({
  controllerName: z
    .string()
    .trim()
    .max(MAX_CONTROLLER_NAME, `El nombre puede tener hasta ${MAX_CONTROLLER_NAME} caracteres.`),
  contactEmail: z.string().transform((value, ctx) => {
    if (!value.trim()) return null;
    const email = normalizeEmail(value);
    if (!email) ctx.addIssue({ code: "custom", message: "Revisa el correo: no parece válido." });
    return email;
  }),
});

/** El responsable y el correo que edita la administración; vacíos, la página usa el texto por defecto. */
export function parsePrivacyContact(
  input: Record<"controllerName" | "contactEmail", string>,
): { ok: true; contact: PrivacyContact } | { ok: false; errors: Partial<Record<keyof PrivacyContact, string>> } {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Partial<Record<keyof PrivacyContact, string>> = {};
    for (const issue of parsed.error.issues) errors[issue.path[0] as keyof PrivacyContact] ??= issue.message;
    return { ok: false, errors };
  }
  return {
    ok: true,
    contact: { controllerName: parsed.data.controllerName || null, contactEmail: parsed.data.contactEmail },
  };
}

/** "16 de diciembre de 2026": desde cuándo rige la versión vigente del aviso. */
export function noticeDate(locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${PRIVACY_NOTICE_VERSION}T00:00:00Z`),
  );
}
