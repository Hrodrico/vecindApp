import { site } from "@/lib/site";
import type { FeatureKey, ModuleKey, ToggleKey } from "@/types/site";
import { boothText, type BoothTerm } from "@/lib/booth-terms";

/**
 * Nombre y efecto de cada sección; se muestran bajo su módulo. `subtitle`: el nombre técnico, más chico bajo
 * el nombre (igual que en Mi Perfil, ej: "Passkey"); no va en los mensajes ni en la auditoría.
 */
export const features: Record<FeatureKey, { label: string; subtitle?: string; description: string }> = {
  parkingPassCard: {
    label: "Tarjeta de visita",
    description:
      "Conserjería entrega una tarjeta a la visita que estaciona, para dejarla a la vista en el parabrisas o la luneta trasera. Apagado, la norma de la tarjeta no aparece antes de reservar.",
  },
  parkingWorkPermit: {
    label: "Permiso por obra",
    description:
      "Una vivienda en obras registra su auto en un estacionamiento de visitas, hasta 2 semanas y máximo 2 a la vez en el condominio. La administración recibe un aviso y puede anularlo o extenderlo. Apagado, nadie registra permisos nuevos y los vigentes siguen hasta su término.",
  },
  communityDocuments: {
    label: "Documentos y formularios",
    description: "Enlaces al reglamento, censos y formularios.",
  },
  communityInfo: {
    label: "Información útil",
    description: "Trámites y avisos prácticos, como el certificado de residencia.",
  },
  communityCommitteeEdits: {
    label: "El comité edita el directorio",
    description:
      "Encendido, el comité cambia teléfonos, cargos y viviendas de los contactos, su orden y el texto de la información útil. Nunca la cuenta bancaria, correos, enlaces ni quién está en cada grupo. Parte apagado.",
  },
  visitorsIdScan: {
    label: "Escanear documento",
    description:
      "Al registrar una visita, conserjería escanea con la cámara la cédula o la licencia de conducir y el RUT se llena solo (con la cédula, también el nombre).",
  },
  visitorsPass: {
    label: "Visitas autorizadas con QR",
    description:
      "El propietario, su cónyuge o el arrendatario autorizan a una visita y le envían un QR de un solo uso. Conserjería lo escanea y el formulario se completa; igual llama a la casa, salvo que hayan pedido lo contrario. También autorizan a las empresas que hacen trabajos en la casa, sin QR.",
  },
  visitorsFrequent: {
    label: "Visitas frecuentes",
    description:
      "El propietario, su cónyuge o el arrendatario piden quién entra sin anunciarse (familia, trabajadora de casa particular); la administración lo aprueba y conserjería lo ve en el libro de visitas frecuentes.",
  },
  maintenanceSupport: {
    label: '"A mí también me pasa"',
    description:
      "En un problema común, los vecinos lo apoyan en vez de reportarlo de nuevo: menos duplicados y se ve cuántos están afectados.",
  },
  residenceCertificate: {
    label: "Certificado de residencia",
    description:
      "Los vecinos lo piden desde la app para sí o para alguien de su vivienda: llega a la administración por correo, ya escrito con nombre, RUT y casa.",
  },
  committeeVehicles: {
    label: "El comité edita patentes",
    description:
      "Encendido, el comité agrega y quita patentes de cualquier vivienda, viendo solo la vivienda y el nombre corto de quienes viven ahí (sin RUT, correo ni teléfono). Parte apagado.",
  },
  contactChangeConcierge: {
    label: "Avisar a conserjería los cambios de contacto",
    description:
      "Cuando un vecino cambia su celular o una patente en Mi Perfil, también le llega el correo a conserjería (a su cuenta, el correo compartido de la caseta), que usa el celular para avisar y la patente para dar acceso. A la administración siempre le llega. Parte apagado.",
  },
  loginPasskey: {
    label: "Ingreso con huella o Face ID",
    subtitle: "Passkey",
    description:
      "Cada persona puede registrar una passkey en Mi Perfil y entrar con un toque, sin esperar el código del correo, que sigue sirviendo de respaldo. Conserjería no la usa (su cuenta es compartida). Antes de encenderlo, actívalo en el panel de Supabase con el dominio real: una passkey sirve solo en ese dominio. Parte apagado.",
  },
  loginTotp: {
    label: "App de códigos",
    subtitle: "Segundo factor",
    description:
      "Cada persona puede activar en Mi Perfil una app como Google Authenticator: después del código del correo se le pide el de la app. Conserjería no la usa (su cuenta es compartida). Si alguien pierde el celular, la administración o el super administrador restablecen su ingreso. Parte apagado.",
  },
  emailNotices: {
    label: "Avisos por correo",
    description:
      "Además de la notificación en la app (que siempre llega), envía cada aviso por correo: solicitudes de mantención, visitas frecuentes, reservas canceladas y cambios de contacto. Apagado, solo llegan a la campana. El código de ingreso, el restablecimiento del ingreso seguro y el certificado de residencia siempre van por correo.",
  },
  pushNotices: {
    label: "Avisos al celular",
    subtitle: "Notificaciones push",
    description:
      "Cada persona puede activarlos en Mi Perfil para enterarse aunque la app esté cerrada: encomiendas, mascotas perdidas y la llegada de una visita frecuente. No dicen el detalle, porque se ven con el celular bloqueado. La campana sigue igual. Antes de encenderlo, configura las claves en Vercel y Supabase. Parte apagado.",
  },
  conciergeShift: {
    label: "Conserje de turno",
    description:
      "Al empezar su turno, cada conserje elige su nombre y escribe su PIN en la caseta: lo que registra la cuenta de conserjería (visitas, reservas, auditoría) queda con su nombre, que ve solo la gestión. Apagado, todo vuelve a decir Conserjería y lo registrado se conserva. Parte apagado.",
  },
  conciergeCommitteeManage: {
    label: "El comité gestiona a los conserjes",
    description:
      "Encendido, el comité también agrega conserjes, aprueba los reemplazos y restablece su PIN. Parte apagado.",
  },
  conciergeWall: {
    label: "Conserjería ve el muro",
    description:
      "Encendido, la cuenta de conserjería ve las publicaciones del muro y sus avisos. Es un espacio de la comunidad, donde puede haber comentarios sobre el propio personal: parte apagado.",
  },
  conciergeMaintenance: {
    label: "Conserjería ve las solicitudes",
    description:
      "Encendido, la cuenta de conserjería ve y reporta solicitudes de mantención de los espacios comunes (ej: una luminaria apagada). Parte apagado.",
  },
  requestsCommitteeCopy: {
    label: "Copia al comité",
    description:
      "Las solicitudes (ej: certificado de residencia) llegan también al correo del comité, que se indica aquí abajo (es el de su grupo en el directorio).",
  },
};

/** Nombre de un módulo o sección para los mensajes, ej: "Escanear documento". */
export function toggleLabel(key: ToggleKey): string {
  return key in site.labels ? site.labels[key as ModuleKey] : features[key as FeatureKey].label;
}

/** Los nombres y efectos con el nombre que usa el condominio para el personal de la caseta (conserje o guardia). */
export function boothFeatures(term: BoothTerm): typeof features {
  return Object.fromEntries(
    Object.entries(features).map(([key, { label, subtitle, description }]) => [
      key,
      { label: boothText(label, term), subtitle, description: boothText(description, term) },
    ]),
  ) as typeof features;
}
