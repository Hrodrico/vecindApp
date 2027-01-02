import { boothText, type BoothTerm } from "@/lib/booth-terms";
import { adminGuideFaqs, adminGuideSections } from "@/lib/guide-admin";
import { normalizeSearch } from "@/lib/search";
import type { ResidentRole } from "@/types/content";
import type { FeatureKey, ModuleKey } from "@/types/site";

/**
 * * Guía de uso: un solo lugar con lo que dice cada sección y cada pregunta frecuente, para quién es y qué módulo o
 * * sección la necesita. Las páginas de /ayuda solo la filtran y la pintan. Los textos se escriben con "conserje" y
 * * "la conserjería" (ver `boothText`) y nunca nombran al condominio: sirven en cualquier comunidad.
 */

export const GUIDE_PATH = "/ayuda";
export const GUIDE_FULL_PATH = "/ayuda/completa";
export const GUIDE_PRINT_PATH = "/ayuda/imprimir";
export const GUIDE_PDF_PATH = "/ayuda/pdf";

/** Para quién es: los vecinos (y quienes viven en el condominio), la caseta o la administración. */
export type GuideAudience = "residents" | "booth" | "admin";
/** De los vecinos: en /ayuda va solo lo básico; el resto, en /ayuda/completa. Las demás guías tienen un solo nivel. */
export type GuideLevel = "basic" | "full";

export type GuideStep = { text: string };

/** * En papel las tareas van numeradas: sus pasos llevan letras (A, B, C…), para no repetir los mismos números. */
export const stepLetter = (index: number) => (index < 26 ? String.fromCharCode(65 + index) : String(index + 1));

/** Un botón o una parte de la pantalla y para qué sirve, en una frase. Apagado su módulo o sección, no se muestra. */
export type GuideOption = { name: string; text: string; module?: ModuleKey; feature?: FeatureKey };

/**
 * * Capturas de la guía: las saca `npm run guide:screenshots` desde el modo demo (datos ficticios) y se guardan en
 * * public/guia/<id>.webp. Las de los vecinos, en celular; las de la caseta, en computador. Siempre en la paleta clara.
 */
export type GuideDevice = "mobile" | "desktop";

export const GUIDE_IMAGE_DIR = "/guia";
/** Las mismas capturas en JPG para el PDF, desde la raíz del proyecto: pdf-lib no lee WebP. */
export const GUIDE_PDF_IMAGE_DIR = "src/assets/guia-pdf";

/** Tamaño de cada captura en píxeles: el celular al doble (pantallas de alta densidad), el computador tal cual. */
export const guideImageSizes: Record<GuideDevice, { width: number; height: number }> = {
  mobile: { width: 824, height: 1280 },
  desktop: { width: 1280, height: 800 },
};

/**
 * Alto / ancho de las capturas de celular del PDF: más altas que las de la página, para que el celular dibujado
 * tenga la proporción de un iPhone (`drawPhone()` en lib/pdf-brand.ts).
 */
export const GUIDE_PDF_PHONE_RATIO = 1.907;

export type GuideImage = {
  /** Qué muestra, para el lector de pantalla. */
  alt: string;
};

export const guideImageSrc = (id: string) => `${GUIDE_IMAGE_DIR}/${id}.webp`;

/** El dispositivo de las capturas de cada público. */
export const guideDevice = (audience: GuideAudience): GuideDevice => (audience === "residents" ? "mobile" : "desktop");

export type GuideSection = {
  id: string;
  audience: GuideAudience;
  level: GuideLevel;
  /** Módulo o sección que la necesita: apagado, la sección no se muestra. Sin ninguno, siempre. */
  module?: ModuleKey;
  feature?: FeatureKey;
  title: string;
  intro?: string;
  steps: GuideStep[];
  /** Qué hace cada opción de la pantalla, tras los pasos. */
  options?: GuideOption[];
  /** Una nota al final, ej: qué pasa si algo falla. */
  tip?: string;
  /** Captura de la pantalla (ver `guideImageSrc`); sin ella, solo los pasos. */
  image?: GuideImage;
  /** La pantalla donde se hace y el texto de su botón; sin texto, "Ir a" y el nombre de su módulo. */
  href?: string;
  linkText?: string;
};

export type GuideFaq = {
  id: string;
  audiences: GuideAudience[];
  topic: string;
  module?: ModuleKey;
  feature?: FeatureKey;
  question: string;
  answer: string;
  /** Lleva a la pantalla o al paso de la guía que lo explica. */
  href?: string;
  linkText?: string;
};

/** Cómo se llaman las cosas en este condominio: el personal de la caseta y cada módulo (`config.labels`). */
export type GuideNames = {
  term: BoothTerm;
  labels: Record<ModuleKey, string>;
};

/**
 * Completa un texto de la guía: "{parking}" con el nombre del módulo en el condominio y "conserje" con el nombre de
 * su personal. Así ningún texto escribe a mano el nombre de un módulo.
 */
export function guideText(text: string, names: GuideNames): string {
  const filled = text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in names.labels ? names.labels[key as ModuleKey] : match,
  );
  return boothText(filled, names.term);
}

/** Lo encendido para quien mira la guía (los módulos visibles para ese perfil y las secciones encendidas). */
export type GuideToggles = {
  modules: Partial<Record<ModuleKey, boolean>>;
  features: Partial<Record<FeatureKey, boolean>>;
};

export const guideAudienceLabels: Record<GuideAudience, string> = {
  residents: "Vecinos",
  booth: "Conserjería",
  admin: "Administración",
};

/** Ancla de una sección dentro de su página, para enlazarla desde una pregunta frecuente. */
export const guideSectionHref = (section: Pick<GuideSection, "id" | "audience" | "level">) =>
  section.audience === "residents" && section.level === "full"
    ? `${GUIDE_FULL_PATH}#${section.id}`
    : `${GUIDE_PATH}${section.audience === "residents" ? "" : `?guia=${guideAudienceParam[section.audience]}`}#${section.id}`;

export const guideSections: GuideSection[] = [
  // * Vecinos: lo básico.
  {
    id: "instalar",
    audience: "residents",
    level: "basic",
    title: "Instala la app en tu celular",
    intro: "No se descarga de una tienda: se agrega desde el navegador y queda con su ícono como cualquier app.",
    steps: [
      { text: "iPhone: abre el enlace de la app en Safari, toca Compartir y luego “Agregar a inicio”." },
      {
        text: "Android: abre el enlace en Chrome, toca los tres puntos (⋮) y luego “Instalar app” o “Agregar a la pantalla principal”.",
      },
      { text: "Desde ahora, ábrela con su ícono en la pantalla de inicio." },
    ],
    tip: "Se hace una sola vez. Si no encuentras la opción, pídele ayuda a alguien de confianza: no hace falta entregarle tu correo ni tu código.",
  },
  {
    id: "ingresar",
    audience: "residents",
    level: "basic",
    title: "Ingresa con el código de tu correo",
    image: { alt: "La página de ingreso, donde se escribe el correo" },
    intro: "No hay contraseña: cada vez que ingresas te llega un código nuevo.",
    steps: [
      { text: "Escribe el correo que entregaste a la administración y toca “Enviar código de acceso”." },
      { text: "Abre el correo que te llegó y copia el código de 6 dígitos." },
      { text: "Escríbelo o pégalo con el botón junto a las casillas y toca “Ingresar”." },
      { text: "La primera vez, lee el resumen del aviso de privacidad, marca la casilla y toca “Entendido”." },
    ],
    tip: "Si no te llega, revisa el spam o promociones. Si dice que tu correo no está habilitado, pide a la administración que lo agregue.",
  },
  {
    id: "pantalla",
    audience: "residents",
    level: "basic",
    title: "Conoce la pantalla",
    intro: "Estos botones y dibujos se repiten en toda la app.",
    steps: [
      { text: "Toca el nombre del condominio, arriba a la izquierda, para volver al inicio." },
      {
        text: "En el celular, abajo están las secciones más usadas. Toca “Más” para ver el resto. En el computador, el menú está al costado.",
      },
      { text: "Arriba a la derecha están la campana, con tus avisos, y tu nombre, con tu perfil y esta ayuda." },
    ],
    options: [
      { name: "Tres puntos (⋮)", text: "Muestran más opciones, como editar o borrar." },
      { name: "Signo más (+)", text: "Abre un formulario para agregar algo." },
      { name: "Flecha hacia abajo", text: "Abre o cierra una parte de la pantalla." },
      { name: "Equis (X)", text: "Cierra una ventana u oculta un aviso." },
      { name: "Signo de pregunta (?)", text: "Explica para qué sirve una opción." },
    ],
    tip: "¿La letra es muy chica? En el celular, separa dos dedos sobre la pantalla para acercarla. En Android, agrándala en Ajustes, Pantalla, y la app en Chrome también la usa. En el computador, aprieta Ctrl y + (en Mac, Cmd y +).",
  },
  {
    id: "perfil",
    audience: "residents",
    level: "basic",
    title: "Revisa tu celular y tus patentes",
    image: { alt: "Mi Perfil con el celular y las patentes de la vivienda" },
    intro: "La conserjería usa tu celular para avisarte y tus patentes para dejarte entrar.",
    steps: [
      { text: "Toca tu nombre arriba a la derecha y luego “Ver perfil”." },
      {
        text: "En Celular, escribe tu número y toca “Guardar celular”. Si ya tienes uno, toca “Editar” para cambiarlo.",
      },
      { text: "En Patentes, toca “+ Patente nueva” para agregar la de tu vehículo." },
    ],
    options: [
      { name: "Celular", text: "El número al que te llama la conserjería." },
      { name: "Patentes", text: "Los vehículos de tu vivienda. Quita los que ya no usas." },
      {
        name: "Publicaciones nuevas del muro",
        text: "Apágalo si no quieres un aviso por cada publicación.",
        module: "wall",
      },
      { name: "Mascotas perdidas", text: "Apágalo si no quieres estos avisos.", module: "pets" },
      { name: "Activar avisos", text: "Te avisamos en el celular aunque la app esté cerrada.", feature: "pushNotices" },
    ],
    tip: "Las patentes las cambian el propietario, su cónyuge o el arrendatario. El nombre y el correo los cambia la administración.",
    href: "/perfil",
    linkText: "Ir a Mi Perfil",
  },
  {
    id: "reservar",
    audience: "residents",
    level: "basic",
    module: "parking",
    title: "Reserva un estacionamiento de visitas",
    image: { alt: "El formulario para reservar un estacionamiento" },
    steps: [
      { text: "Abre {parking} y lee “Antes de reservar”: son las normas del condominio." },
      { text: "Elige el día, la hora de inicio y la duración. Solo aparecen los horarios disponibles." },
      {
        text: "Toca los estacionamientos que necesites, uno por visita, y luego “Reservar”. Otro toque lo desmarca. Los azules son para personas con discapacidad.",
      },
      { text: "Para anularla, toca “Cancelar” en tu reserva. Si ya empezó, “Liberar” la deja libre desde ahora." },
    ],
    options: [
      { name: "Tus reservas", text: "Las que tienes vigentes. Cuentan para toda tu vivienda." },
      { name: "Cancelar", text: "Anula una reserva que aún no empieza." },
      { name: "Liberar", text: "Termina la que está en curso, para que otro vecino lo pueda usar." },
      {
        name: "¿Tienes una obra en tu casa?",
        text: "Pide un estacionamiento de visitas por algunos días, si la administración ya autorizó la obra.",
        feature: "parkingWorkPermit",
      },
    ],
    tip: "Es solo para tus visitas. Si tu visita se va antes, libéralo.",
    href: "/estacionamientos",
  },
  {
    id: "encomiendas",
    audience: "residents",
    level: "basic",
    module: "parcels",
    title: "Tus encomiendas",
    image: { alt: "La página de {parcels} con las encomiendas por retirar" },
    intro: "Cuando la conserjería recibe algo para ti, te llega un aviso en la campana.",
    steps: [
      { text: "Abre {parcels} para ver lo que está esperándote en la caseta." },
      {
        text: "¿Esperas algo? Toca “Avisar que espero una”, elige la empresa y el día, y dile a la conserjería qué hacer.",
      },
      { text: "Si alguien de fuera la retira por ti, toca “Autorizar a otra persona” en la encomienda." },
      { text: "Si no es tuya, toca “No es mío” para que la conserjería la corrija." },
    ],
    options: [
      { name: "Avisar que espero una", text: "Le dices a la caseta qué viene y si debe recibirlo." },
      { name: "Autorizar a otra persona", text: "Alguien que no vive contigo la retira, con su nombre y documento." },
      { name: "No es mío", text: "Avisa que se equivocaron de persona." },
    ],
    tip: "Quienes viven contigo pueden retirarla sin autorización, pero el aviso te llega solo a ti.",
    href: "/encomiendas",
  },
  {
    id: "notificaciones",
    audience: "residents",
    level: "basic",
    title: "La campana",
    image: { alt: "La lista de notificaciones" },
    steps: [
      { text: "La campana de arriba muestra cuántos avisos no has leído." },
      { text: "Tócala para ver los últimos; toca uno para ir a lo que avisa." },
      { text: "En “Ver todas” están todos, con filtros de leídas y no leídas." },
    ],
    options: [
      { name: "Marcar todas como leídas", text: "Quita el número de la campana. No borra los avisos." },
      { name: "Ver todas", text: "Abre la lista completa, con los avisos anteriores." },
    ],
    href: "/notificaciones",
    linkText: "Ver todas las notificaciones",
  },

  // * Vecinos: la guía completa, un módulo por sección.
  {
    id: "visitas",
    audience: "residents",
    level: "full",
    module: "visitors",
    title: "Tus visitas",
    image: { alt: "Las visitas de la vivienda" },
    steps: [
      { text: "En {visitors} ves quién entró a tu vivienda en los últimos 30 días y quién sigue dentro." },
      { text: "Si una visita necesita más tiempo en el estacionamiento, pídelo a la conserjería." },
    ],
    options: [
      { name: "Dentro", text: "La visita aún no registra su salida." },
      {
        name: "Autorizar una visita o empresa",
        text: "Avisa a la caseta antes de que llegue.",
        feature: "visitorsPass",
      },
      { name: "Visitas frecuentes", text: "Personas que entran sin que te llamen.", feature: "visitorsFrequent" },
    ],
    href: "/visitas",
  },
  {
    id: "acceso-previo",
    audience: "residents",
    level: "full",
    module: "visitors",
    feature: "visitorsPass",
    title: "Autoriza una visita antes de que llegue",
    steps: [
      { text: "En {visitors}, toca “Autorizar una visita o empresa” y completa sus datos." },
      { text: "Envíale el mensaje con el QR: al llegar, lo muestra en la caseta y entra más rápido." },
    ],
    options: [
      { name: "Visita", text: "Familia o amigos. Recibe un QR, que es un cuadro que la caseta lee con la cámara." },
      { name: "Empresa", text: "Quienes vienen a trabajar a tu casa. La caseta siempre te llama cuando llegan." },
      { name: "No me llamen cuando llegue", text: "Tu visita entra directo, sin que la conserjería te pregunte." },
      { name: "Enviar QR", text: "Manda el QR a tu visita por WhatsApp o correo." },
      { name: "Anular autorización", text: "Si ya no viene. Avísale tú, porque no le llega ningún aviso." },
    ],
    tip: "El QR sirve solo ese día y una sola vez.",
    href: "/visitas",
  },
  {
    id: "visitas-frecuentes",
    audience: "residents",
    level: "full",
    module: "visitors",
    feature: "visitorsFrequent",
    title: "Visitas frecuentes",
    image: { alt: "Las visitas frecuentes de la vivienda" },
    intro: "Familia, la trabajadora de casa particular o amistades que entran sin que la conserjería te llame.",
    steps: [
      { text: "En {visitors}, abre “Visitas frecuentes” y toca “Agregar visita frecuente”." },
      {
        text: "Escribe su nombre, su RUT o documento y, si viene en auto, sus patentes. Toca “Pedir visita frecuente”.",
      },
      { text: "Queda pendiente hasta que la administración la apruebe; te llega un aviso." },
    ],
    options: [
      { name: "Por aprobar", text: "La administración todavía no la revisa." },
      { name: "Agregar patente", text: "Suma otro vehículo. También espera la aprobación." },
      { name: "Dar de baja", text: "Desde ese momento, la conserjería te vuelve a llamar cuando llegue." },
    ],
    tip: "Las piden el propietario, su cónyuge o el arrendatario.",
    href: "/visitas/frecuentes",
    linkText: "Ir a Visitas frecuentes",
  },
  {
    id: "solicitudes",
    audience: "residents",
    level: "full",
    module: "maintenance",
    title: "Reporta un problema",
    image: { alt: "El formulario para reportar un problema" },
    steps: [
      { text: "En {maintenance}, abre Mantención y toca “Reportar un problema”." },
      { text: "Escribe qué pasa, elige si es de un espacio común o de tu vivienda y agrega fotos si ayudan." },
      { text: "Sigue su avance en la misma solicitud. Cuando quede resuelta, confirma si se arregló." },
    ],
    options: [
      { name: "Abierta", text: "Ya la recibimos, pero nadie la ha tomado." },
      { name: "En progreso", text: "Alguien está trabajando en eso." },
      { name: "Resuelta", text: "El trabajo está hecho. Responde si quedó bien." },
      { name: "Descartada", text: "No se hará. La nota explica por qué." },
      { name: "Preguntas y respuestas", text: "Para conversar con quienes la resuelven." },
    ],
    tip: "Si otro vecino ya reportó lo mismo en un espacio común, toca “A mí también me pasa” en vez de reportarlo otra vez.",
    href: "/solicitudes/mantencion",
    linkText: "Ir a Mantención",
  },
  {
    id: "certificado",
    audience: "residents",
    level: "full",
    module: "maintenance",
    feature: "residenceCertificate",
    title: "Certificado de residencia",
    image: { alt: "El formulario del certificado de residencia" },
    steps: [
      { text: "En {maintenance}, abre Certificado de residencia." },
      { text: "Elige para quién es y, si quieres, el motivo." },
      { text: "Según el condominio, lo descargas de inmediato en PDF o se lo pides a la administración por correo." },
    ],
    tip: "Sirve para acreditar tu domicilio. Los de tu vivienda que siguen vigentes se pueden descargar de nuevo.",
    href: "/solicitudes/certificado-residencia",
    linkText: "Ir al certificado",
  },
  {
    id: "mascotas",
    audience: "residents",
    level: "full",
    module: "pets",
    title: "Censo de mascotas",
    image: { alt: "El censo de mascotas" },
    steps: [
      { text: "En {pets}, toca “Agregar mascota”. Bastan una foto, su nombre y qué animal es." },
      {
        text: "Si se pierde, ábrela, toca los tres puntos (⋮) y “Avisar al condominio que se perdió”: todos reciben el aviso.",
      },
      { text: "Cuando aparezca, abre su ficha y toca “Marcar como encontrada”." },
    ],
    options: [
      { name: "Editar datos y fotos", text: "Corrige la ficha o cambia su foto." },
      {
        name: "Avisar al condominio que se perdió",
        text: "Les llega a todos con su foto y tu celular, para que te llamen.",
      },
      { name: "Marcar como encontrada", text: "Avisa que apareció y quita el aviso." },
      { name: "Dar de baja", text: "Cuando murió o ya no vive contigo." },
      { name: "Pedir la baja", text: "Si la registró la administración, ella la autoriza. Cuéntale el motivo." },
      {
        name: "Vi una mascota suelta",
        text: "Avísale a la conserjería, con el lugar y una foto si puedes. Nadie ve tu nombre.",
      },
      {
        name: "Aviso de la conserjería",
        text: "Si tu mascota anda suelta, te llega solo a ti y a tu casa. Responde “Voy en camino” o “No es la mía”.",
      },
    ],
    tip: "Las registran el propietario, su cónyuge o el arrendatario. Los demás vecinos solo ven las que están perdidas.",
    href: "/mascotas",
  },
  {
    id: "muro",
    audience: "residents",
    level: "full",
    module: "wall",
    title: "El muro",
    steps: [
      { text: "En {wall} están las publicaciones de la comunidad: eventos, fotos y noticias." },
      { text: "Puedes dar me gusta y comentar. Si no quieres el aviso de cada publicación, apágalo en Mi Perfil." },
    ],
    options: [
      { name: "Corazón", text: "Dice que te gusta. Tócalo otra vez para quitarlo." },
      { name: "Comentarios", text: "Los leen todos los vecinos, con tu nombre." },
      { name: "Etiquetas", text: "Arriba, para ver solo un tema." },
    ],
    href: "/muro",
  },
  {
    id: "avisos",
    audience: "residents",
    level: "full",
    module: "announcements",
    title: "Avisos de la conserjería y la administración",
    image: { alt: "La lista de avisos" },
    steps: [
      { text: "En {announcements} están los cortes, trabajos, objetos perdidos y comunicados oficiales." },
      {
        text: "El más importante sale también en tu inicio; “Ver los…” te lleva al resto. Abrir uno lo marca como leído.",
      },
    ],
    options: [
      { name: "Vigentes", text: "Lo que está pasando ahora." },
      { name: "Anteriores", text: "Los que ya terminaron." },
      { name: "Tipo", text: "Muestra solo una clase de aviso. Ej: cortes." },
    ],
    href: "/avisos",
  },
  {
    id: "comunidad",
    audience: "residents",
    level: "full",
    module: "community",
    title: "Contactos y datos útiles",
    image: { alt: "Los contactos del condominio" },
    steps: [
      {
        text: "En {community} están los teléfonos de la caseta, la administración y el comité, la cuenta del condominio y la información útil.",
      },
    ],
    options: [
      { name: "Contactos", text: "Toca un teléfono para llamar o un correo para escribir." },
      { name: "Cuenta del condominio", text: "Los datos para transferir, con un botón para copiarlos." },
      { name: "Documentos y formularios", text: "El reglamento y otros enlaces.", feature: "communityDocuments" },
      { name: "Información útil", text: "Trámites y datos prácticos.", feature: "communityInfo" },
    ],
    href: "/comunidad",
  },
  {
    id: "indicadores",
    audience: "residents",
    level: "full",
    module: "indicators",
    title: "{indicators}",
    image: { alt: "Los gráficos de los indicadores" },
    steps: [
      { text: "En {indicators} ves los números del condominio de los últimos 12 meses y los de tu vivienda." },
      { text: "Toca la estrella de un gráfico para verlo también en tu inicio." },
    ],
    options: [
      { name: "Tu vivienda", text: "Lo de tu casa este mes. Solo lo ven quienes viven en ella." },
      { name: "Ver como tabla", text: "Los mismos números en una lista, más fácil de leer." },
      { name: "Estrella", text: "Deja ese gráfico en tu inicio." },
    ],
    href: "/indicadores",
  },
  {
    id: "seguridad",
    audience: "residents",
    level: "full",
    feature: "loginPasskey",
    title: "Entra con huella o Face ID",
    steps: [
      { text: "En Mi Perfil, en Seguridad del ingreso, registra este dispositivo." },
      { text: "La próxima vez, toca “Entrar con huella o Face ID” sin escribir tu correo." },
    ],
    tip: "Regístralo solo en tu propio celular, nunca en uno prestado o compartido.",
    href: "/perfil",
    linkText: "Ir a Mi Perfil",
  },

  // * La administración: en su propio archivo, porque es la más larga.
  ...adminGuideSections,

  // * La caseta: una sola guía, ordenada por lo que se hace en el turno.
  {
    id: "caseta-ingresar",
    audience: "booth",
    level: "basic",
    title: "La cuenta de la caseta",
    intro: "Es una cuenta compartida, con el correo de la caseta. Queda abierta entre turnos.",
    steps: [
      {
        text: "Si la app pide el correo, escribe el de la caseta, toca “Enviar código de acceso” y escribe el código que llega.",
      },
      { text: "No cierres sesión al irte: el siguiente conserje necesitaría el código del correo." },
    ],
    image: { alt: "La pantalla de ingreso en el computador, con el campo del correo y el botón para pedir el código." },
  },
  {
    id: "caseta-turno",
    audience: "booth",
    level: "basic",
    feature: "conciergeShift",
    title: "Empieza tu turno",
    steps: [
      {
        text: "Al abrir la app, toca tu nombre y escribe tu PIN, que es tu clave de números. La primera vez, el PIN que escribas queda como el tuyo.",
      },
      { text: "En tu primer turno, lee el aviso de privacidad, marca la casilla y toca “Entendido”." },
      {
        text: "Si tienes la huella registrada, al tocar tu nombre aparece un QR, que es un cuadro para leer con la cámara. Escanéalo con tu celular y pon tu huella.",
      },
      { text: "Al irte, toca tu nombre arriba y “Terminar mi turno”." },
    ],
    options: [
      {
        name: "Generar otro QR",
        text: "El QR dura 2 minutos. Si vence, toca aquí y escanea el nuevo.",
        feature: "conciergeFingerprint",
      },
      {
        name: "Usar mi PIN",
        text: "Si no tienes el celular a mano o la huella falla.",
        feature: "conciergeFingerprint",
      },
      {
        name: "Terminar mi turno",
        text: "Úsalo siempre al irte. Si se te olvida, se cierra solo en el cambio de turno o cuando otro conserje se identifica. La cuenta queda abierta para quien sigue.",
      },
      { name: "Seguir con mi turno", text: "Si tu relevo no llega, sigues con tu nombre." },
      { name: "Seguir sin identificarme", text: "Solo si hay apuro. Lo que registres queda sin tu nombre." },
    ],
    tip: "¿Estás de reemplazo y no apareces? Toca “No estoy en la lista” y regístrate: trabajas de inmediato mientras la administración te aprueba.",
    href: "/turno",
    linkText: "Ir al turno",
  },
  {
    id: "caseta-visitas",
    audience: "booth",
    level: "basic",
    module: "visitors",
    title: "Registra una visita",
    image: { alt: "El formulario para registrar el ingreso de una visita" },
    steps: [
      { text: "En {visitors}, en “Registrar ingreso”, elige la vivienda escribiendo su número." },
      {
        text: "Toca “Escanear” y acerca a la cámara la cédula, la licencia o el QR de la visita, o escribe el nombre y el RUT.",
      },
      {
        text: "Agrega la patente y, si estaciona, el estacionamiento: la lista dice cuáles son para personas con discapacidad. Toca “Registrar ingreso”.",
      },
      { text: "Cuando se va, búscala en “Dentro del condominio” y toca “Registrar salida”." },
    ],
    options: [
      { name: "Visita", text: "Familia o amigos de la vivienda." },
      { name: "Es extranjero (sin RUT chileno)", text: "Permite escribir el pasaporte u otro documento." },
      { name: "Patente extranjera", text: "Acepta patentes con otro formato." },
      { name: "Extender plazo", text: "Suma horas si la vivienda lo pide." },
      { name: "Historial de visitas", text: "Busca ingresos de otros días." },
    ],
    tip: "Un repartidor sin cédula se registra con “Registrar sin identificar”, con su patente o una descripción.",
    href: "/visitas",
  },
  {
    id: "caseta-estacionamientos",
    audience: "booth",
    level: "basic",
    module: "parking",
    title: "Ocupación de estacionamientos",
    image: { alt: "La ocupación de los estacionamientos como semáforo" },
    steps: [
      {
        text: "En {parking} ves cada uno como un semáforo: verde libre, amarillo se ocupa pronto y rojo ocupado. Los de personas con discapacidad, libres, van en azul.",
      },
      { text: "Si una visita se fue antes, toca “Liberar” en su reserva." },
      {
        text: "Si una visita se pasó del plazo, en {visitors} toca “Extender” o pídele que se retire según las normas.",
      },
    ],
    options: [
      { name: "Liberar", text: "Termina ahora una reserva en curso." },
      {
        name: "Cancelar reserva",
        text: "Anula una futura. A quien la hizo le llega un aviso, así que confirma antes con la vivienda.",
      },
    ],
    href: "/estacionamientos/ocupacion",
  },
  {
    id: "caseta-encomiendas",
    audience: "booth",
    level: "basic",
    module: "parcels",
    title: "Recibe y entrega encomiendas",
    image: { alt: "La página de {parcels} de la caseta" },
    steps: [
      { text: "En {parcels}, en “Registrar encomienda”, elige qué llegó, la casa y el destinatario." },
      { text: "Revisa la casa en grande y toca “Confirmar y avisar”: al destinatario le llega el aviso." },
      { text: "Si quieres, toca “Avisar por WhatsApp” para escribirle con el mensaje listo." },
      { text: "Al retirarla, toca “Entregar” y elige quién la retira." },
    ],
    options: [
      { name: "Carta certificada", text: "Siempre es importante, porque tiene plazos." },
      { name: "Es esta", text: "El vecino ya la había anunciado: completa los datos por ti." },
      { name: "La rechacé", text: "El vecino pidió no recibirla. Le llega el aviso." },
      { name: "Corregir casa o destinatario", text: "En los tres puntos (⋮), si te equivocaste al registrarla." },
      { name: "Cerrar sin entregar", text: "Solo en casos especiales, ej: ya no vive aquí. Pide un motivo." },
    ],
    tip: "Arriba en {parcels} están las indicaciones de los vecinos (qué recibir y qué no): revísalas en cada turno.",
    href: "/encomiendas",
  },
  {
    id: "caseta-avisos",
    audience: "booth",
    level: "basic",
    module: "announcements",
    title: "Publica un aviso",
    image: { alt: "El formulario para publicar un aviso" },
    steps: [
      { text: "En {announcements}, toca “Publicar aviso” o un aviso rápido ya escrito." },
      {
        text: "Elige el tipo, a quién va y hasta cuándo se muestra, y publícalo. También te llega a la campana, para que veas cómo lo reciben.",
      },
      { text: "Cuando termine (volvió la luz, apareció la mascota), ciérralo con “Ya terminó”." },
    ],
    options: [
      { name: "Trabajos y visitas técnicas", text: "Ej: vienen a medir la luz." },
      { name: "Cortes y seguridad", text: "Ej: corte de agua o de luz." },
      { name: "Perdido o encontrado", text: "Ej: unas llaves. No muestres datos personales en la foto." },
      { name: "Comunicado", text: "Un mensaje oficial, con imágenes o un PDF." },
    ],
    href: "/avisos",
  },
  {
    id: "caseta-mascotas",
    audience: "booth",
    level: "basic",
    module: "pets",
    title: "Avisa al responsable de una mascota",
    intro: "Para una mascota suelta, sin correa o que dejó fecas. El aviso le llega solo a su casa.",
    steps: [
      { text: "En {pets}, busca la mascota o elige Perros o Gatos, y compara las fotos." },
      { text: "Ábrela, toca los tres puntos (⋮) y “Avisar al responsable”. Elige qué pasó y dónde." },
      { text: "Si nadie responde, llama o escribe por WhatsApp desde el mismo aviso." },
      { text: "Si no aparece, toca “Avisar al condominio que se perdió”: ahí les llega a todos." },
    ],
    options: [
      {
        name: "Avisos de residentes",
        text: "Lo que vio un vecino, sin su nombre. “Buscarla en el censo” compara las fotos; si no está, anótalo en el libro.",
      },
      { name: "Voy en camino", text: "La casa ya respondió: no hace falta llamar." },
      { name: "Entregada", text: "Si la tenías en la conserjería, tócalo cuando la vengan a buscar." },
      {
        name: "No es la mía",
        text: "La casa dice que no es su mascota. El aviso se cierra: no discutas, revisa las fotos.",
      },
    ],
    tip: "Nunca digas que avisó un vecino ni des pistas. Si no sabes de quién es, no avises a ninguna casa: anótalo en el libro de novedades.",
    href: "/mascotas",
  },
  {
    id: "caseta-libro",
    audience: "booth",
    level: "basic",
    module: "logbook",
    title: "Libro de novedades",
    image: { alt: "El libro de novedades del día" },
    steps: [
      { text: "En {logbook}, anota cada novedad de tu turno (rondas, portón, cámaras) o un reclamo de un vecino." },
      { text: "Usa las frases rápidas para lo que se anota en cada turno." },
      { text: "Puedes corregir lo tuyo hasta el cambio de turno; lo anterior queda a la vista." },
    ],
    options: [
      { name: "Novedad", text: "Lo que pasó en el turno. No le avisa a nadie." },
      { name: "Reclamo", text: "Le llega un aviso a la administración, que te responde ahí mismo." },
    ],
    href: "/libro",
  },
];

export const guideFaqs: GuideFaq[] = [
  ...adminGuideFaqs,
  {
    id: "codigo-no-llega",
    audiences: ["residents", "booth"],
    topic: "Ingreso",
    question: "No me llega el código",
    answer:
      "Revisa el spam o promociones y espera un minuto antes de pedir otro. Si dice que tu correo no está habilitado, pide a la administración que lo agregue.",
  },
  {
    id: "codigo-vencido",
    audiences: ["residents", "booth"],
    topic: "Ingreso",
    question: "El código no funciona",
    answer: "Usa el del último correo que te llegó, apenas lo recibas. Si igual no funciona, pide uno nuevo.",
  },
  {
    id: "contrasena",
    audiences: ["residents"],
    topic: "Ingreso",
    question: "¿Tengo que crear una contraseña?",
    answer: "No. Cada vez que ingresas te llega un código a tu correo.",
  },
  {
    id: "instalar",
    audiences: ["residents"],
    topic: "Ingreso",
    question: "¿Cómo dejo la app en mi celular?",
    answer:
      "Desde el navegador: en iPhone, Compartir → “Agregar a inicio”; en Android, los tres puntos (⋮) → “Instalar app”.",
    href: "#instalar",
    linkText: "Ver los pasos",
  },
  {
    id: "cambiar-correo",
    audiences: ["residents"],
    topic: "Mi perfil",
    question: "¿Cómo cambio mi correo o mi nombre?",
    answer: "Los cambia la administración: escríbele. Tu celular lo cambias tú en Mi Perfil.",
    href: "/perfil",
    linkText: "Ir a Mi Perfil",
  },
  {
    id: "patente",
    audiences: ["residents"],
    topic: "Mi perfil",
    question: "¿Cómo agrego la patente de mi auto?",
    answer: "En Mi Perfil, toca “+ Patente nueva”. La agregan el propietario, su cónyuge o el arrendatario.",
    href: "/perfil",
    linkText: "Ir a Mi Perfil",
  },
  {
    id: "cancelar-reserva",
    audiences: ["residents"],
    topic: "{parking}",
    module: "parking",
    question: "¿Cómo cancelo una reserva?",
    answer: "En {parking}, toca “Cancelar” en tu reserva. Si ya empezó, “Liberar” la deja libre desde ahora.",
    href: "/estacionamientos",
    linkText: "Ir a {parking}",
  },
  {
    id: "varias-visitas",
    audiences: ["residents"],
    topic: "{parking}",
    module: "parking",
    question: "¿Puedo reservar para varias visitas a la vez?",
    answer:
      "Sí, si llegan a la misma hora: en {parking}, toca un estacionamiento por cada visita y luego “Reservar”. Hay un máximo de reservas por vivienda, y un permiso por obra cuenta como una. Si llegan a distinta hora, haz una reserva por cada horario.",
    href: "/estacionamientos",
    linkText: "Ir a {parking}",
  },
  {
    id: "quien-reservo",
    audiences: ["residents"],
    topic: "{parking}",
    module: "parking",
    question: "¿Puedo ver quién reservó un estacionamiento?",
    answer: "No: para evitar conflictos, solo ves los horarios ocupados. La conserjería sabe quién lo ocupa.",
  },
  {
    id: "quien-esta-en-la-caseta",
    audiences: ["residents"],
    topic: "Caseta",
    feature: "conciergeOnDuty",
    question: "¿Quién está en la caseta?",
    answer:
      "En tu inicio, “En la caseta” muestra el primer nombre y la foto del conserje de turno y de quienes trabajaron hoy. Si tuviste un problema otro día, pregunta a la administración.",
    href: "/",
    linkText: "Ir al inicio",
  },
  {
    id: "encomienda-otro",
    audiences: ["residents"],
    topic: "{parcels}",
    module: "parcels",
    question: "¿Alguien puede retirar mi encomienda?",
    answer:
      "Quienes viven contigo, sí. Para alguien de fuera, toca “Autorizar a otra persona” en la encomienda con su nombre y documento.",
    href: "/encomiendas",
    linkText: "Ir a {parcels}",
  },
  {
    id: "encomienda-no-recibir",
    audiences: ["residents"],
    topic: "{parcels}",
    module: "parcels",
    question: "No quiero que reciban un paquete",
    answer: "Toca “Avisar que espero una” y elige que no la reciban. La conserjería lo ve en cada turno.",
    href: "/encomiendas",
    linkText: "Ir a {parcels}",
  },
  {
    id: "visita-frecuente",
    audiences: ["residents"],
    topic: "{visitors}",
    module: "visitors",
    feature: "visitorsFrequent",
    question: "¿Cómo hago que alguien entre sin que me llamen?",
    answer: "Pídela como visita frecuente. Queda pendiente hasta que la administración la apruebe.",
    href: "/visitas/frecuentes",
    linkText: "Ir a Visitas frecuentes",
  },
  {
    id: "reportar",
    audiences: ["residents"],
    topic: "{maintenance}",
    module: "maintenance",
    question: "Algo está malo en el condominio",
    answer:
      "Repórtalo en {maintenance} → Mantención con fotos. Si ya está reportado, súmate con “A mí también me pasa”.",
    href: "/solicitudes/mantencion",
    linkText: "Ir a Mantención",
  },
  {
    id: "silenciar",
    audiences: ["residents"],
    topic: "Avisos",
    question: "Me llegan demasiados avisos",
    answer: "En Mi Perfil puedes apagar los de publicaciones nuevas del muro y los de mascotas perdidas.",
    href: "/perfil",
    linkText: "Ir a Mi Perfil",
  },
  {
    id: "caseta-cerrar-sesion",
    audiences: ["booth"],
    topic: "Turno",
    question: "¿Cierro sesión al terminar mi turno?",
    answer:
      "No. Toca tu nombre arriba y “Terminar mi turno”. Cerrar sesión obliga al siguiente a pedir el código del correo.",
  },
  {
    id: "caseta-pin",
    audiences: ["booth"],
    topic: "Turno",
    feature: "conciergeShift",
    question: "Olvidé mi PIN o quedó bloqueado",
    answer:
      "Tras 5 intentos queda bloqueado 15 minutos. Si lo olvidaste, pide a la administración que lo restablezca; mientras, toca “Seguir sin identificarme”.",
    href: "/turno",
    linkText: "Ir al turno",
  },
  {
    id: "caseta-que-ven",
    audiences: ["booth"],
    topic: "Turno",
    feature: "conciergeShift",
    question: "¿Qué ven de mí los vecinos?",
    answer:
      "Si la administración lo enciende, ven tu primer nombre, tu foto y hasta qué hora estás de turno, durante tu turno y el resto del día en que lo empezaste. Si te presentan en un aviso, ven también tu apellido. Nunca ven tu RUT ni tus turnos de otros días. La foto la sube la administración: pídele que la cambie o la quite.",
  },
  {
    id: "caseta-relevo",
    audiences: ["booth"],
    topic: "Turno",
    feature: "conciergeShift",
    question: "Mi relevo no llegó",
    answer:
      "Al cambio de turno, tu nombre ya sale elegido. Escribe tu PIN y toca “Seguir con mi turno”, o usa tu huella, para seguir con tu nombre.",
  },
  {
    id: "caseta-sin-cedula",
    audiences: ["booth"],
    topic: "{visitors}",
    module: "visitors",
    question: "Llegó un repartidor sin cédula",
    answer:
      "Elige repartidor o transporte y marca “Registrar sin identificar”. Anota la patente o, sin vehículo, cómo es (ej: Rappi, bicicleta roja).",
    href: "/visitas",
    linkText: "Ir a Visitas",
  },
  {
    id: "caseta-escaner",
    audiences: ["booth"],
    topic: "{visitors}",
    module: "visitors",
    feature: "visitorsIdScan",
    question: "El escáner no lee la cédula",
    answer:
      "Acércala dentro del recuadro, quieta y sin reflejos. Si sigue sin leer, escribe el nombre y el RUT a mano.",
  },
  {
    id: "caseta-plazo",
    audiences: ["booth"],
    topic: "{visitors}",
    module: "visitors",
    question: "Una visita se pasó del plazo",
    answer:
      "Su estacionamiento sigue ocupado hasta que registres la salida. Si la vivienda pide más tiempo, toca “Extender” en la visita.",
    href: "/visitas",
    linkText: "Ir a Visitas",
  },
  {
    id: "caseta-no-es",
    audiences: ["booth"],
    topic: "{parcels}",
    module: "parcels",
    question: "Un vecino dice que la encomienda no es suya",
    answer: "Queda “En revisión”: toca “Corregir destinatario” y elige a quién va antes de entregarla.",
    href: "/encomiendas",
    linkText: "Ir a {parcels}",
  },
  {
    id: "caseta-sin-celular",
    audiences: ["booth"],
    topic: "{parcels}",
    module: "parcels",
    question: "El vecino no tiene celular registrado",
    answer:
      "La app le avisa igual en la campana. Pide a la administración que agregue su celular: así puedes llamarlo o escribirle por WhatsApp.",
  },
];

/** ¿Lo que pide esta sección o pregunta está encendido? */
const isOn = (item: { module?: ModuleKey; feature?: FeatureKey }, toggles: GuideToggles) =>
  (!item.module || Boolean(toggles.modules[item.module])) && (!item.feature || Boolean(toggles.features[item.feature]));

/** Las secciones para ese público y nivel (solo los vecinos tienen; sin nivel, todas), con los nombres del condominio. */
export function guideSectionsFor(
  audience: GuideAudience,
  level: GuideLevel | undefined,
  toggles: GuideToggles,
  names: GuideNames,
): GuideSection[] {
  const fill = (text: string) => guideText(text, names);
  return guideSections
    .filter(
      (section) => section.audience === audience && (!level || audience !== "residents" || section.level === level),
    )
    .filter((section) => isOn(section, toggles))
    .map((section) => {
      const linkText = section.linkText ?? (section.module && `Ir a {${section.module}}`);
      return {
        ...section,
        title: fill(section.title),
        intro: section.intro && fill(section.intro),
        tip: section.tip && fill(section.tip),
        image: section.image && { alt: fill(section.image.alt) },
        steps: section.steps.map((step) => ({ text: fill(step.text) })),
        options: section.options
          ?.filter((option) => isOn(option, toggles))
          .map((option) => ({ name: fill(option.name), text: fill(option.text) })),
        linkText: section.href && linkText ? fill(linkText) : undefined,
      };
    });
}

export type GuideFaqView = GuideFaq & {
  /** Pregunta, respuesta y tema sin tildes ni mayúsculas, para el buscador. */
  searchText: string;
  /** Entre las que se ven sin buscar ni tocar "Ver todas las preguntas". */
  featured: boolean;
};

/** Cuántas preguntas se ven de entrada: el resto queda tras "Ver todas las preguntas" (el buscador busca en todas). */
export const GUIDE_FAQS_VISIBLE = 5;

/**
 * Las más consultadas de cada público, en orden. Si alguna está apagada (su módulo no se usa), se completa con las
 * siguientes de la lista general hasta llegar a `GUIDE_FAQS_VISIBLE`.
 */
const featuredFaqs: Record<GuideAudience, string[]> = {
  residents: ["codigo-no-llega", "cancelar-reserva", "patente", "encomienda-otro", "visita-frecuente"],
  booth: ["caseta-sin-cedula", "caseta-cerrar-sesion", "caseta-plazo", "caseta-no-es", "caseta-pin"],
  admin: ["admin-no-entra", "admin-mudanza", "admin-pin", "admin-reemplazo", "admin-apagar"],
};

/**
 * Las preguntas frecuentes para ese público. Un enlace que empieza con "#" apunta a una sección de la guía, que puede
 * estar en otra página (lo completo de los vecinos) o apagada: entonces la pregunta queda sin enlace.
 */
export function guideFaqsFor(audience: GuideAudience, toggles: GuideToggles, names: GuideNames): GuideFaqView[] {
  const fill = (text: string) => guideText(text, names);
  const sections = guideSections.filter((section) => section.audience === audience && isOn(section, toggles));
  const faqs = guideFaqs.filter((faq) => faq.audiences.includes(audience) && isOn(faq, toggles));
  const ids = faqs.map(({ id }) => id);
  // * Primero las más consultadas que estén encendidas y luego el resto, sin repetir, hasta completar las visibles.
  const order = new Set([...featuredFaqs[audience].filter((id) => ids.includes(id)), ...ids]);
  const featured = new Set([...order].slice(0, GUIDE_FAQS_VISIBLE));
  return faqs.map((faq) => {
    const question = fill(faq.question);
    const answer = fill(faq.answer);
    const topic = fill(faq.topic);
    const section = faq.href?.startsWith("#") ? sections.find(({ id }) => `#${id}` === faq.href) : undefined;
    const href = faq.href?.startsWith("#") ? section && guideSectionHref(section) : faq.href;
    return {
      ...faq,
      topic,
      question,
      answer,
      href,
      linkText: href && faq.linkText ? fill(faq.linkText) : undefined,
      searchText: normalizeSearch(`${topic} ${question} ${answer}`),
      featured: featured.has(faq.id),
    };
  });
}

/**
 * Qué guías ve cada perfil y cuál abre primero. La administración y el super administrador ven todas y parten en la
 * suya: también capacitan a la caseta y responden a los vecinos. El comité ve la de vecinos y la de la caseta.
 */
export function guideAudiences(role: ResidentRole): GuideAudience[] {
  switch (role) {
    case "concierge":
      return ["booth"];
    case "committee":
      return ["residents", "booth"];
    case "admin":
    case "superadmin":
      return ["admin", "booth", "residents"];
    default:
      return ["residents"];
  }
}

/** La guía pedida en la URL (`?guia=vecinos|conserjeria|administracion`), si el perfil la ve; si no, la primera de las suyas. */
export function parseGuideAudience(value: string | string[] | undefined, role: ResidentRole): GuideAudience {
  const audiences = guideAudiences(role);
  return audiences.find((audience) => guideAudienceParam[audience] === value) ?? audiences[0];
}

/** El valor de `?guia=` de cada guía. */
export const guideAudienceParam: Record<GuideAudience, string> = {
  residents: "vecinos",
  booth: "conserjeria",
  admin: "administracion",
};
