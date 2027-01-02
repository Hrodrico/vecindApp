import { site } from "@/lib/site";
import type { FeatureKey, ModuleKey, ToggleKey } from "@/types/site";
import { boothText, type BoothTerm } from "@/lib/booth-terms";

type ToggleInfo = { label: string; subtitle?: string; description: string; help?: string };

/**
 * Nombre y efecto de cada sección; se muestran bajo su módulo. `subtitle`: el nombre técnico, más chico bajo
 * el nombre (igual que en Mi Perfil, ej: "Passkey"); no va en los mensajes ni en la auditoría. `description` es
 * una frase corta y `help`, el resto: qué pasa al apagarla o quién la ve, en el signo de pregunta.
 */
export const features: Record<FeatureKey, ToggleInfo> = {
  parkingPassCard: {
    label: "Tarjeta de visita",
    description: "La visita deja a la vista la tarjeta que entrega conserjería.",
    help: "Va en el parabrisas o la luneta trasera. Apagado, la norma de la tarjeta no aparece antes de reservar.",
  },
  parkingWorkPermit: {
    label: "Permiso por obra",
    description: "Una vivienda en obras usa un estacionamiento de visitas.",
    help: "Hasta 2 semanas y máximo 2 a la vez en el condominio. La administración recibe un aviso y puede anularlo o extenderlo. Apagado, nadie registra permisos nuevos y los vigentes siguen hasta su término.",
  },
  communityDocuments: {
    label: "Documentos y formularios",
    description: "Enlaces al reglamento, censos y formularios.",
  },
  communityInfo: {
    label: "Información útil",
    description: "Trámites y avisos prácticos.",
    help: "Por ejemplo, cómo pedir el certificado de residencia.",
  },
  committeeModules: {
    label: "Encender y apagar módulos",
    description: "Entra a Administración y cambia los módulos y sus secciones.",
    help: "También cambia el correo del comité. Nunca lo que da permisos al comité o a conserjería, los avisos ni los plazos: eso sigue siendo de la administración.",
  },
  committeeWall: {
    label: "Publicar y moderar el muro",
    description: "Publica, maneja etiquetas y el próximo evento.",
    help: "También borra publicaciones y comentarios de otros. Apagado, comenta y da me gusta como cualquier vecino.",
  },
  committeeMaintenance: {
    label: "Gestionar solicitudes",
    description: "Responde y cambia el estado de las solicitudes.",
    help: "Ve también las de cada vivienda, quién reportó cada una, el proveedor y el costo. Apagado, ve solo las de los espacios comunes y las suyas.",
  },
  committeePets: {
    label: "Ver el censo de mascotas",
    description: "Ve las mascotas de todas las viviendas.",
    help: "También puede avisar que una se perdió o apareció. Apagado, ve solo las suyas y las perdidas.",
  },
  committeeAnnouncements: {
    label: "Publicar avisos",
    description: "Ej: la citación a una asamblea, con su documento.",
    help: "Corrige y borra los que publicó. Ve cuántas viviendas leyeron cada aviso, no cuáles.",
  },
  committeeLogbook: {
    label: "Leer el libro de novedades",
    description: "Lo que anota la caseta en cada turno, y responder y cerrar los reclamos.",
    help: "Los reclamos le llegan a la campana. No escribe en el libro: eso lo hace la conserjería.",
  },
  communityCommitteeEdits: {
    label: "Editar el directorio",
    description: "Teléfonos, cargos y el texto de la información útil.",
    help: "También la vivienda y el orden de los contactos. Nunca la cuenta bancaria, correos, enlaces ni quién está en cada grupo.",
  },
  visitorsIdScan: {
    label: "Escanear documento",
    description: "La cámara llena los datos de la visita.",
    help: "Conserjería escanea la cédula o la licencia de conducir y el RUT se llena solo (con la cédula, también el nombre). Ninguna imagen se guarda.",
  },
  visitorsPass: {
    label: "Visitas autorizadas con QR",
    description: "La vivienda envía a su visita un QR de un solo uso.",
    help: "Lo hacen el propietario, su cónyuge o el arrendatario. Conserjería lo escanea y el formulario se completa; igual llama a la casa, salvo que hayan pedido lo contrario. También autorizan a las empresas que hacen trabajos en la casa, sin QR.",
  },
  visitorsFrequent: {
    label: "Visitas frecuentes",
    description: "Personas que entran sin que las anuncien.",
    help: "El propietario, su cónyuge o el arrendatario las piden (familia, trabajadora de casa particular), la administración las aprueba y conserjería las ve en el libro de visitas frecuentes.",
  },
  maintenanceSupport: {
    label: '"A mí también me pasa"',
    description: "Los vecinos apoyan un problema común ya reportado.",
    help: "Así no se reporta de nuevo y se ve a cuántos afecta.",
  },
  residenceCertificate: {
    label: "Certificado de residencia",
    description: "Los vecinos lo piden desde la app.",
    help: "Para sí o para alguien de su vivienda. Llega a la administración por correo, ya escrito con nombre, RUT y casa (con el certificado en PDF, lo descarga en vez de pedirlo).",
  },
  residenceCertificatePdf: {
    label: "Certificado en PDF",
    description: "El vecino lo descarga al instante, firmado, en vez de pedirlo por correo.",
    help: "Con folio, vigencia y un QR que cualquiera puede escanear para verificarlo. Antes de encenderlo, completa los datos de la empresa y carga la firma en Administración → Certificado de residencia. Reemplaza a la solicitud por correo: al apagarlo, vuelve el correo.",
  },
  committeeVehicles: {
    label: "Editar patentes",
    description: "Agrega y quita patentes de cualquier vivienda.",
    help: "Ve solo la vivienda y el nombre corto de quienes viven ahí, sin RUT, correo ni teléfono.",
  },
  contactChangeConcierge: {
    label: "Avisar a conserjería los cambios de contacto",
    description: "Le llega por correo cada cambio de celular o patente.",
    help: "Cuando un vecino los cambia en Mi Perfil, el aviso va al correo compartido de la caseta: el celular sirve para avisar y la patente, para dar acceso. A la administración siempre le llega.",
  },
  loginPasskey: {
    label: "Ingreso con huella o Face ID",
    subtitle: "Passkey",
    description: "Entrar con un toque, sin esperar el código.",
    help: "Cada persona la registra en Mi Perfil y el código del correo queda de respaldo. Conserjería no la usa: su cuenta es compartida. Antes de encenderlo, actívalo en el panel de Supabase con el dominio real: una passkey sirve solo en ese dominio.",
  },
  loginTotp: {
    label: "App de códigos",
    subtitle: "Segundo factor",
    description: "Pide un segundo código al ingresar.",
    help: "Cada persona activa en Mi Perfil una app como Google Authenticator y, después del código del correo, se le pide el de la app. Conserjería no la usa: su cuenta es compartida. Si alguien pierde el celular, la administración o el super administrador restablecen su ingreso.",
  },
  emailNotices: {
    label: "Avisos por correo",
    description: "Cada aviso de la app llega también por correo.",
    help: "Solicitudes de mantención, visitas frecuentes, reservas canceladas y cambios de contacto. Apagado, solo llegan a la campana. El código de ingreso, el restablecimiento del ingreso seguro y el certificado de residencia siempre van por correo.",
  },
  pushNotices: {
    label: "Avisos al celular",
    subtitle: "Notificaciones push",
    description: "Llegan aunque la app esté cerrada.",
    help: "Cada persona los activa en Mi Perfil: encomiendas, mascotas perdidas, la llegada de una visita frecuente y los avisos urgentes. No dicen el detalle, porque se ven con el celular bloqueado. La campana sigue igual. Antes de encenderlo, configura las claves en Vercel y Supabase.",
  },
  intercom: {
    label: "El condominio usa citófono",
    description: "A quien no tiene celular se le avisa por citófono.",
    help: "Solo cambia lo que la app le indica a conserjería. Apagado, se avisa por celular y, si un vecino no lo tiene registrado, la app pide que la administración lo agregue.",
  },
  conciergeShift: {
    label: "Conserje de turno",
    description: "Cada conserje se identifica con su PIN al empezar.",
    help: "Lo que registra la cuenta de conserjería (visitas, reservas, auditoría) queda con su nombre, que ve solo la gestión. Apagado, todo vuelve a decir Conserjería y lo registrado se conserva.",
  },
  conciergeFingerprint: {
    label: "Identificarse con huella",
    subtitle: "Passkey",
    description: "Cada conserje usa la huella o el Face ID de su celular.",
    help: "La caseta muestra un QR que el conserje escanea con su celular. Registra su huella la primera vez, después de su PIN, y el PIN sigue sirviendo de respaldo. La huella nunca sale de su celular. Necesita el conserje de turno encendido.",
  },
  conciergeOnDuty: {
    label: "Mostrar a los vecinos quién está de turno",
    subtitle: "En la caseta",
    description: "Ven su primer nombre y su foto en el inicio.",
    help: "Aparece quien se identificó en la caseta y quienes ingresaron hoy. Nunca el apellido, el RUT ni los turnos de otros días. Antes de encenderlo, avísales a los conserjes y carga su foto en Conserjes de la caseta. Necesita el conserje de turno encendido.",
  },
  conciergeCommitteeManage: {
    label: "Gestionar a los conserjes",
    description: "Agrega conserjes y aprueba los reemplazos.",
    help: "También edita sus datos, los da de baja y restablece su PIN.",
  },
  conciergeWall: {
    label: "Conserjería ve el muro",
    description: "Ve las publicaciones y recibe sus avisos.",
    help: "Es un espacio de la comunidad, donde puede haber comentarios sobre el propio personal.",
  },
  conciergeMaintenance: {
    label: "Conserjería ve las solicitudes",
    description: "Ve y reporta problemas de los espacios comunes.",
    help: "Por ejemplo, una luminaria apagada. En las solicitudes puede haber comentarios sobre el propio personal.",
  },
  requestsCommitteeCopy: {
    label: "Copia al comité",
    description: "Las solicitudes llegan también al correo del comité.",
    help: "Por ejemplo, el certificado de residencia. El correo se indica aquí abajo: es el de su grupo en el directorio.",
  },
};

/** Qué es cada módulo y, en `help`, qué pasa al apagarlo, para que quien lo apaga sepa el efecto. */
export const modules: Record<ModuleKey, { description: string; help: string }> = {
  parking: {
    description: "Los vecinos reservan para sus visitas.",
    help: "Apagado, desaparece del menú y nadie puede reservar. Las reservas hechas se conservan.",
  },
  wall: {
    description: "Publicaciones de la comunidad.",
    help: "Con fotos, me gusta y comentarios, y el aviso del próximo evento. Apagado, se conservan.",
  },
  visitors: {
    description: "Registro de quién entra y a qué vivienda.",
    help: "Lo lleva conserjería, con dónde estaciona cada visita; cada vivienda ve las suyas. Apagado, se conserva el registro.",
  },
  community: {
    description: "Contactos y datos para pagos.",
    help: "Los del comité, la administración y conserjería. Apagado, también se apagan sus secciones.",
  },
  maintenance: {
    description: "Reportes de mantención y certificados.",
    help: "Vecinos y personal reportan problemas (luminarias, portones, aseo…), que la gestión resuelve, y los vecinos piden certificados. Apagado, se conservan.",
  },
  pets: {
    description: "Censo de mascotas y aviso si una se pierde.",
    help: "Cada vivienda registra las suyas con foto. El censo completo lo ven conserjería y la administración. Apagado, se conserva.",
  },
  parcels: {
    description: "Reemplaza el libro de la caseta.",
    help: "Conserjería registra las encomiendas y solo el destinatario recibe el aviso. Apagado, no hay avisos ni recordatorios y se conserva lo registrado.",
  },
  announcements: {
    description: "Conserjería y la administración informan a la comunidad.",
    help: "Trabajos, cortes, algo perdido o comunicados, con foto o documento, para todos o para algunas casas. Llegan a la campana y, si quien publica lo marca, al celular. Apagado, se conservan.",
  },
  logbook: {
    description: "Lo que la conserjería anota en cada turno, en vez del libro de papel.",
    help: "Novedades y reclamos con la hora, por turno. Lo leen la administración y los responsables del comité habilitados; los vecinos no. Los reclamos llegan a la campana. Apagado, se conserva lo anotado.",
  },
  indicators: {
    description: "Cómo se usa la app y cómo funciona la comunidad, mes a mes.",
    help: "Totales de los últimos 12 meses: los vecinos ven estacionamientos y solicitudes, el comité todo en totales y la administración también el detalle por vivienda. Conserjería no los ve. Apagado, se siguen calculando.",
  },
};

/** Nombre de un módulo o sección para los mensajes, ej: "Escanear documento". */
export function toggleLabel(key: ToggleKey): string {
  return key in site.labels ? site.labels[key as ModuleKey] : features[key as FeatureKey].label;
}

/** Los textos con el nombre que usa el condominio para el personal de la caseta (conserje o guardia). */
function withTerm<T extends Record<string, Partial<ToggleInfo>>>(texts: T, term: BoothTerm): T {
  const t = (text: string | undefined) => text && boothText(text, term);
  return Object.fromEntries(
    Object.entries(texts).map(([key, info]) => [
      key,
      { ...info, ...(info.label && { label: t(info.label) }), description: t(info.description), help: t(info.help) },
    ]),
  ) as T;
}

export const boothFeatures = (term: BoothTerm) => withTerm(features, term);
export const boothModules = (term: BoothTerm) => withTerm(modules, term);
