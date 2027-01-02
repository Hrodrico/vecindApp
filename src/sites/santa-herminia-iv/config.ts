import type { ParkingSpot, SiteConfig } from "@/types/site";

// * Los estacionamientos 12 y 13 son para personas con discapacidad; el resto, para visitas de todo el condominio.
// ! La base guarda lo mismo (`parking_spots.accessible`) y lo valida al reservar: si cambian, va con una migración.
const accessibleSpots = ["12", "13"];
const spots: ParkingSpot[] = Array.from({ length: 13 }, (_, i) => ({
  id: String(i + 1),
  label: `Estacionamiento ${i + 1}`,
  accessible: accessibleSpots.includes(String(i + 1)),
}));

// TODO: reemplazar la URL por el dominio real y agregar el contacto de la administración antes de publicar.
export const config: SiteConfig = {
  name: "Santa Herminia IV",
  kind: "Condominio",
  shortName: "Santa Herminia IV",
  tagline: "La comunidad de Santa Herminia IV",
  description: "App privada de los vecinos del Condominio Santa Herminia IV.",
  url: "https://vecindapp-fawn.vercel.app",
  locale: "es-CL",
  timeZone: "America/Santiago",
  contact: {},
  branding: {
    // * Árbol recortado de public/logos/Logo SH4.png.
    mark: "/logos/santa-herminia-mark.png",
    // * El logo entero de public/logos/Logo SH4.png, sin su fondo ni su marco.
    cover: "/logos/santa-herminia-cover.png",
  },
  // * Colores del logo: azul petróleo y crema.
  theme: {
    primary: "#0B4A58",
    primaryForeground: "#FFFFFF",
    accent: "#D9C9A0",
    accentForeground: "#0B2F38",
    accentText: "#76592A",
    background: "#FBFAF7",
    foreground: "#13262B",
    surface: "#F2EEE5",
    muted: "#52646A",
    border: "#DDD5C6",
    danger: "#B42318",
    dangerForeground: "#FFFFFF",
    success: "#1E7A3E",
    successForeground: "#FFFFFF",
    accessible: "#1D5FBF",
    accessibleForeground: "#FFFFFF",
    warning: "#E9B23A",
    warningForeground: "#13262B",
    chart1: "#00869C",
    chart2: "#E36A2E",
    chart3: "#8657D6",
    chart4: "#A98800",
  },
  themeDark: {
    primary: "#6FB6C2",
    primaryForeground: "#062228",
    accent: "#D9C9A0",
    accentForeground: "#1A1A1A",
    accentText: "#E3D4AE",
    background: "#0C1A1E",
    foreground: "#E7EEEF",
    surface: "#14272C",
    muted: "#9FB1B5",
    border: "#263B41",
    danger: "#F97066",
    dangerForeground: "#1A1A1A",
    success: "#5CC98A",
    successForeground: "#062228",
    accessible: "#7DB0F7",
    accessibleForeground: "#0A1F3D",
    warning: "#F2C55C",
    warningForeground: "#1A1A1A",
    chart1: "#22A7BB",
    chart2: "#E06A33",
    chart3: "#9C84EE",
    chart4: "#B88A0A",
  },
  modules: {
    parking: true,
    wall: true,
    visitors: true,
    community: true,
    maintenance: true,
    pets: true,
    parcels: true,
    announcements: true,
    logbook: true,
    indicators: true,
  },
  features: {
    // * Conserjería entrega una tarjeta a la visita que estaciona; sin ella, la norma "pass-card" no se muestra.
    parkingPassCard: true,
    // * Permiso por obra: un residente usa un estacionamiento de visitas mientras hay obras en su casa.
    parkingWorkPermit: true,
    communityDocuments: true,
    communityInfo: true,
    // * El comité edita lo simple del directorio (teléfonos, cargos); parte apagado y lo enciende la administración.
    communityCommitteeEdits: true,
    // * Escanear el QR de la cédula al registrar una visita (llena el RUT; usa la cámara del celular).
    visitorsIdScan: true,
    // * Visitas frecuentes ("libro rojo"): las pide la vivienda, las aprueba la administración y conserjería no las anuncia.
    visitorsFrequent: true,
    // * Acceso previo: la vivienda autoriza a una visita y le envía un QR de un solo uso; la caseta no escribe sus datos.
    visitorsPass: true,
    // * Mantención: correos de aviso y "A mí también me pasa" (se apagan desde Administración).
    maintenanceSupport: true,
    // * Solicitudes: pedir el certificado de residencia desde la app (correo a la administración).
    residenceCertificate: true,
    // * El vecino descarga el certificado en PDF, con folio, firma y un QR que lo verifica; parte apagado y lo
    // * enciende la administración cuando cargó los datos de la empresa y la firma.
    residenceCertificatePdf: true,
    // * Copia de las solicitudes al correo del grupo del comité en el directorio (se edita en Administración).
    requestsCommitteeCopy: true,
    // * El comité agrega y quita patentes de las viviendas; parte apagado y lo enciende la administración.
    committeeVehicles: true,
    contactChangeConcierge: true,
    // * Ingreso con passkey (huella o Face ID) y app de códigos como segundo factor; parten apagados y los
    // * enciende el super administrador (antes, configurarlos en el panel de Supabase con el dominio real).
    loginPasskey: true,
    loginTotp: true,
    emailNotices: true,
    // * Avisos al celular aunque la app esté cerrada (push); parte apagado y lo enciende el super administrador.
    pushNotices: true,
    // * Citófono para avisar a quien no tiene celular: este condominio no lo usa; parte apagado.
    intercom: true,
    // * Permisos del comité: valen solo para sus responsables (Administración → Comité).
    committeeModules: true,
    committeeWall: true,
    committeeMaintenance: true,
    committeePets: true,
    committeeAnnouncements: true,
    // * Los responsables del comité leen el libro de novedades y responden los reclamos; parte apagado.
    committeeLogbook: true,
    // * Conserje de turno: quien usa la cuenta de la caseta se identifica con su nombre y PIN; parte apagado.
    conciergeShift: true,
    // * Huella de cada conserje en su celular, en vez del PIN (el PIN queda de respaldo); parte apagado.
    conciergeFingerprint: true,
    // * Los vecinos ven quién está de turno en la caseta (primer nombre y foto); parte apagado.
    conciergeOnDuty: true,
    conciergeCommitteeManage: true,
    // * La caseta ve el muro y las solicitudes solo si la administración lo enciende; parten apagados.
    conciergeWall: true,
    conciergeMaintenance: true,
  },
  labels: {
    parking: "Estacionamientos",
    wall: "Muro",
    visitors: "Visitas",
    community: "Comunidad",
    // * El módulo de mantención agrupa las solicitudes: Mantención y Certificado de residencia.
    maintenance: "Solicitudes",
    pets: "Mascotas",
    parcels: "Encomiendas",
    announcements: "Avisos",
    logbook: "Libro de novedades",
    indicators: "Indicadores",
  },
  parking: {
    spots,
    notices: [
      {
        id: "visitors-only",
        enabled: true,
        icon: "visitors",
        title: "Solo para visitas",
        message:
          "Los estacionamientos son para tus visitas: los residentes no pueden usarlos. Estaciona solo en los espacios permitidos.",
      },
      {
        id: "work-permit",
        enabled: true,
        feature: "parkingWorkPermit",
        icon: "works",
        title: "Excepción por obra",
        message:
          "Si una obra ya autorizada por la administración no te deja usar tu estacionamiento, registra un permiso más abajo en esta página.",
      },
      {
        id: "fine",
        enabled: true,
        icon: "fine",
        title: "Multa de 1 UF",
        message: "Exceder el tiempo reservado o no respetar estas normas conlleva una multa de 1 UF para tu vivienda.",
      },
      {
        id: "pass-card",
        enabled: true,
        feature: "parkingPassCard",
        icon: "card",
        title: "Tarjeta de visita",
        message:
          "La conserjería entregará una tarjeta a tu visita. Debe dejarla a la vista en el parabrisas o la luneta trasera y devolverla al salir. Si no la devuelve, se cobrará su reposición a tu vivienda.",
      },
    ],
    // * Reglamento interno (artículos 7, 15, 17, 18 y 22).
    workRules: {
      title: "Primero pide la autorización de tu obra",
      message:
        "Escribe a la administración con los datos técnicos: qué vas a hacer, medidas, materiales y el plano o proyecto. Pide también usar un estacionamiento de visitas y di por cuántos días. La administración revisa que cumpla el reglamento y puede aprobarla, pedirte cambios o rechazarla. Registra el estacionamiento solo cuando te responda que autoriza ambas cosas.",
      points: [
        "Trabajos con ruido: lunes a viernes de 8:30 a 18:00 y sábado de 9:00 a 14:00. Domingos y festivos, no se permiten.",
        "Escombros: retíralos a más tardar 3 días después de terminar.",
      ],
    },
  },
  // * Plazo de las visitas en estacionamientos de visitas: aviso 30 min antes y cuánto se puede extender.
  visitors: {
    warningMinutes: 30,
    extendHourOptions: [1, 2, 4],
    // * Teléfono de la visita: opcional (conserjería lo anota si la visita lo da).
    phone: "optional",
  },
  // * Fotos del muro: se comprimen en el celular antes de subirlas y el servidor vuelve a validarlas.
  // * 1280 px y calidad 0,7: casi igual en la pantalla del celular y la mitad del peso (Storage del plan gratis: 1 GB).
  wall: {
    maxPhotosPerPost: 10,
    maxPhotoDimension: 1280,
    maxPhotoBytes: 300_000,
    photoQuality: 0.7,
    thumbDimension: 480,
    thumbMaxBytes: 60_000,
    // * 2 filas de 3 en escritorio; una columna en celular.
    excerptLength: 120,
  },
  // * Mantención: lo que vecinos y personal reportan (comunes o de una vivienda). El id se guarda en la base.
  maintenance: {
    categories: [
      { id: "common-areas", label: "Áreas comunes y aseo" },
      { id: "lighting", label: "Iluminación" },
      { id: "gates", label: "Portones y accesos" },
      { id: "gardens", label: "Jardines y árboles" },
      { id: "water", label: "Agua, alcantarillado y drenaje" },
      { id: "other", label: "Otro" },
    ],
    // * Plazo según prioridad, en horas: urgente 2 días, normal 7.
    dueHours: { urgent: 48, normal: 168 },
    confirmAfterDays: 7,
    maxPhotosPerRequest: 4,
    maxPhotoDimension: 1280,
    maxPhotoBytes: 300_000,
    photoQuality: 0.7,
    thumbDimension: 480,
    thumbMaxBytes: 60_000,
  },
  // * Censo de mascotas: de 1 a 3 fotos por mascota (la primera es la principal), livianas como las del muro.
  pets: {
    maxPhotosPerPet: 3,
    maxPhotoDimension: 1280,
    maxPhotoBytes: 300_000,
    photoQuality: 0.7,
    thumbDimension: 480,
    thumbMaxBytes: 60_000,
  },
  // * Encomiendas: las empresas que más llegan ("Otra" siempre está) y una foto chica del paquete, porque son muchas
  // * al año y comparten el espacio de las demás fotos (Storage del plan gratis: 1 GB).
  parcels: {
    couriers: [
      { id: "mercado-libre", label: "Mercado Libre" },
      { id: "falabella", label: "Falabella" },
      { id: "paris", label: "Paris" },
      { id: "ripley", label: "Ripley" },
      { id: "chilexpress", label: "Chilexpress" },
      { id: "blue-express", label: "Blue Express" },
      { id: "starken", label: "Starken" },
      { id: "correos-chile", label: "Correos de Chile" },
    ],
    maxPhotoDimension: 960,
    maxPhotoBytes: 120_000,
    photoQuality: 0.65,
    thumbDimension: 320,
    thumbMaxBytes: 30_000,
  },
  // * Avisos: fotos livianas como las del muro y un PDF (ej: la citación a una asamblea).
  // * Foto de cada conserje: una sola versión, sirve para la tarjeta del inicio y para imprimir su ficha.
  concierges: {
    maxPhotoDimension: 640,
    maxPhotoBytes: 90_000,
    photoQuality: 0.75,
    thumbDimension: 160,
    thumbMaxBytes: 20_000,
  },
  announcements: {
    maxPhotos: 3,
    maxPhotoDimension: 1280,
    maxPhotoBytes: 300_000,
    photoQuality: 0.7,
    thumbDimension: 480,
    thumbMaxBytes: 60_000,
    maxDocumentBytes: 2_500_000,
  },
  // * Libro de novedades: fotos livianas como las de Encomiendas (son muchas al año).
  logbook: {
    maxPhotos: 3,
    maxPhotoDimension: 960,
    maxPhotoBytes: 120_000,
    photoQuality: 0.65,
    thumbDimension: 320,
    thumbMaxBytes: 30_000,
  },
  // * Cargos del comité en el directorio, en este orden. Puede haber varios con el mismo cargo (ej: dos asesores).
  committee: {
    positions: [
      { id: "president", label: "Presidente/a", forms: { male: "Presidente", female: "Presidenta" } },
      { id: "treasurer", label: "Tesorero/a", forms: { male: "Tesorero", female: "Tesorera" } },
      { id: "secretary", label: "Secretario/a", forms: { male: "Secretario", female: "Secretaria" } },
      { id: "advisor", label: "Asesor/a", forms: { male: "Asesor", female: "Asesora" } },
    ],
  },
  residenceCertificate: {
    template: [
      "Estimada administración:",
      "Junto con saludar, solicito un certificado de residencia que acredite que en la {vivienda} del {condominio} vive:",
      "{personas}",
      "{motivo}",
      "Quedo atento(a) a su respuesta. Muchas gracias.",
      "{solicitante}",
      "{fecha}",
    ].join("\n\n"),
    purposes: ["Registro Social de Hogares", "Trámite municipal", "Trámite bancario", "Postulación o beca"],
    // * La redacción del certificado en papel de la administración; *…* va en negrita.
    document: [
      "Por medio del presente certificado, con fecha {fecha}, la empresa {empresa}, RUT {rutEmpresa}, quien administra la comunidad {condominio}, RUT {rutCondominio}, ubicada en {direccion}, comuna de {comuna}, siendo esta última representada por {representante}, RUT {rutRepresentante}, da cuenta de lo siguiente:",
      "*Que en el antes mencionado condominio, específicamente en la dirección {direccion}, {vivienda}, de la comuna de {comuna}, {vive} en esta unidad:*",
      "{personas}",
      "*{motivo}*",
    ].join("\n\n"),
    purposeLine: "Se extiende el presente documento para ser presentado en: {motivo}.",
    noPurposeLine: "Se extiende el presente documento para los fines que se estimen convenientes.",
  },
};
