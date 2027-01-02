import type { ResidentRole } from "@/types/content";
import type { ModuleKey, SiteConfig } from "@/types/site";

/** Ícono de cada destino; el componente de navegación lo traduce a un SVG. */
export type NavIcon =
  | "home"
  | "parking"
  | "wall"
  | "visitors"
  | "community"
  | "maintenance"
  | "pets"
  | "parcels"
  | "announcements"
  | "logbook"
  | "indicators"
  | "settings";

export type NavItem = {
  href: string;
  label: string;
  /** Nombre para la pestaña del celular cuando el completo no cabe (ej: "Estacionar"). */
  shortLabel?: string;
  icon: NavIcon;
};

/** URL pública de cada módulo (en español, la ve el vecino). */
export const moduleHrefs: Record<ModuleKey, string> = {
  parking: "/estacionamientos",
  wall: "/muro",
  visitors: "/visitas",
  community: "/comunidad",
  maintenance: "/solicitudes",
  pets: "/mascotas",
  parcels: "/encomiendas",
  announcements: "/avisos",
  logbook: "/libro",
  indicators: "/indicadores",
};

const moduleIcons: Record<ModuleKey, NavIcon> = {
  parking: "parking",
  wall: "wall",
  visitors: "visitors",
  community: "community",
  maintenance: "maintenance",
  pets: "pets",
  parcels: "parcels",
  announcements: "announcements",
  logbook: "logbook",
  indicators: "indicators",
};

/**
 * * Nombre corto de la pestaña del celular, cuando el completo no cabe en una línea. Es una decisión de
 * * diseño de la app, no de cada condominio: por eso vive aquí y no en la config.
 */
const moduleShortLabels: Partial<Record<ModuleKey, string>> = {
  parking: "Estacionar",
  logbook: "Libro",
};

/**
 * * Orden del menú de cada perfil: lo que más usa primero. Visitas y Estacionamientos van juntos (una visita
 * * estaciona), luego Muro, Solicitudes y Comunidad, y al final Indicadores, que se mira de vez en cuando (justo
 * * sobre Administración). En el celular, los 4 primeros van en la barra.
 */
const moduleOrders = {
  resident: [
    "parking",
    "visitors",
    "parcels",
    "announcements",
    "logbook",
    "pets",
    "wall",
    "maintenance",
    "community",
    "indicators",
  ],
  concierge: [
    "visitors",
    "parking",
    "parcels",
    "logbook",
    "announcements",
    "pets",
    "wall",
    "maintenance",
    "community",
    "indicators",
  ],
  management: [
    "announcements",
    "parcels",
    "visitors",
    "parking",
    "logbook",
    "pets",
    "wall",
    "maintenance",
    "community",
    "indicators",
  ],
} satisfies Record<string, ModuleKey[]>;

export type NavAudience = keyof typeof moduleOrders;

/** A qué orden del menú corresponde cada perfil: vecinos (también comité y eventos), la caseta o la gestión. */
export function navAudience(role: ResidentRole): NavAudience {
  if (role === "concierge") return "concierge";
  if (role === "admin" || role === "superadmin") return "management";
  return "resident";
}

export const ADMIN_HREF = "/administracion";

/** Responsables del comité y qué pueden hacer (administración y super administrador). */
export const COMMITTEE_HREF = `${ADMIN_HREF}/comite`;

/** Módulos contratados por el condominio (solo super administrador). */
export const PLAN_HREF = `${ADMIN_HREF}/plan`;

/** Mi Perfil: datos de contacto, patentes de la vivienda y preferencias. */
export const PROFILE_HREF = "/perfil";

/** Historial de visitas con búsqueda, para conserjería y administración. */
export const VISITOR_HISTORY_HREF = "/visitas/historial";

/** Encomiendas recibidas, con búsqueda. Para conserjería y administración. */
export const PARCEL_HISTORY_HREF = "/encomiendas/historial";

/** Una encomienda en la lista (la suya, o la de la caseta). */
export const parcelHref = (id: string) => `${moduleHrefs.parcels}#encomienda-${id}`;

/** Visitas frecuentes: la vivienda pide las suyas; conserjería y administración ven el libro. */
export const FREQUENT_VISITORS_HREF = "/visitas/frecuentes";

/** Acceso previo: los titulares autorizan a una visita y le envían su QR. */
export const VISITOR_PASSES_HREF = "/visitas/autorizadas";

/** Visto bueno de las visitas frecuentes y su límite. Para la administración. */
export const FREQUENT_REVIEW_HREF = "/administracion/visitas-frecuentes";

/** Mantenedor de etiquetas del muro. Para quien publica en el muro. */
export const WALL_TAGS_HREF = "/muro/etiquetas";

/** Aviso del próximo evento en el inicio. Para quien publica en el muro. */
export const UPCOMING_EVENT_HREF = "/muro/proximo-evento";

/** Ocupación de estacionamientos: quién ocupa cada uno. Para conserjería y administración. */
export const PARKING_OCCUPANCY_HREF = "/estacionamientos/ocupacion";

/** Conserjes de la caseta (gestión) y la pantalla del turno (cuenta de conserjería). */
export const CONCIERGES_HREF = "/administracion/conserjes";
/** Turnos de la caseta, mes a mes (solo la administración). */
export const CONCIERGE_SHIFTS_HREF = `${CONCIERGES_HREF}/turnos`;
export const CERTIFICATE_ADMIN_HREF = "/administracion/certificado";
export const CONCIERGE_SHIFT_HREF = "/turno";
/** Registrar la huella del conserje de turno (después de su PIN, o desde el menú de la cuenta). */
export const CONCIERGE_FINGERPRINT_HREF = "/turno/huella";

/** Un aviso completo y la página para publicar uno. */
export const announcementHref = (id: string) => `${moduleHrefs.announcements}/${id}`;
export const NEW_ANNOUNCEMENT_HREF = `${moduleHrefs.announcements}/nuevo`;
export const ANNOUNCEMENT_TEMPLATES_HREF = `${moduleHrefs.announcements}/rapidos`;
/** Publicar con un aviso rápido: el formulario parte lleno. */
export const templateAnnouncementHref = (id: string) => `${NEW_ANNOUNCEMENT_HREF}?rapido=${encodeURIComponent(id)}`;

/** Resumen imprimible de los indicadores (comité y administración) y su CSV (administración). */
export const INDICATORS_ASSEMBLY_HREF = `${moduleHrefs.indicators}/asamblea`;
export const INDICATORS_CSV_HREF = `${moduleHrefs.indicators}/csv`;

/** Un registro del libro de novedades y las frases rápidas de la caseta. */
export const logbookHref = (id: string) => `${moduleHrefs.logbook}/${id}`;
export const LOGBOOK_PHRASES_HREF = `${moduleHrefs.logbook}/frases`;

/** Ficha de una mascota del censo (también la de una perdida, que ve todo el condominio). */
export const petHref = (id: string) => `${moduleHrefs.pets}/${id}`;

/**
 * Destinos de la navegación principal: el inicio, los módulos indicados en `modules` y, para
 * quien puede administrar, la administración.
 */
export function buildNavigation(
  config: Pick<SiteConfig, "modules" | "labels">,
  options: {
    admin?: boolean;
    /**
     * Destino de cada módulo para este usuario, si no es el de siempre (ej: conserjería va al
     * la ocupación de estacionamientos porque no reserva).
     */
    hrefs?: Partial<Record<ModuleKey, string>>;
    /** Orden del menú según el perfil (sin él, el de los vecinos). */
    audience?: NavAudience;
  } = {},
): NavItem[] {
  const items: NavItem[] = [{ href: "/", label: "Inicio", icon: "home" }];
  for (const key of moduleOrders[options.audience ?? "resident"]) {
    if (config.modules[key]) {
      items.push({
        href: options.hrefs?.[key] ?? moduleHrefs[key],
        label: config.labels[key],
        shortLabel: moduleShortLabels[key],
        icon: moduleIcons[key],
      });
    }
  }
  if (options.admin) items.push({ href: ADMIN_HREF, label: "Administración", icon: "settings" });
  return items;
}

/** Un destino está activo en su ruta y sus subrutas; el inicio, solo en "/". */
export function isActiveHref(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Pestañas de la barra inferior del celular: con más destinos, las últimas van en "Más". */
export const BOTTOM_TABS = 5;

/**
 * Reparte los destinos en la barra inferior: si caben todos, van todos; si no, los primeros
 * `BOTTOM_TABS - 1` y el resto en "Más" (el orden ya pone primero lo más usado).
 */
export function splitNavigation(items: NavItem[], tabs = BOTTOM_TABS): { tabs: NavItem[]; more: NavItem[] } {
  if (items.length <= tabs) return { tabs: items, more: [] };
  return { tabs: items.slice(0, tabs - 1), more: items.slice(tabs - 1) };
}

/**
 * * Pestañas del celular: sin el inicio, al que se llega tocando el logo del header; así su lugar queda
 * * para un módulo (ej: Mascotas o Solicitudes) y los demás se corren a la izquierda.
 */
export function bottomNavigation(items: NavItem[], tabs = BOTTOM_TABS): { tabs: NavItem[]; more: NavItem[] } {
  return splitNavigation(
    items.filter((item) => item.href !== "/"),
    tabs,
  );
}

/** Lado de la barra lateral en computador; cada persona lo elige en Mi Perfil y queda en su navegador. */
export type NavSide = "left" | "right";

export const NAV_SIDE_STORAGE_KEY = "nav-side";

/** Barra lateral comprimida (solo íconos): se alterna con el botón ☰ del header y queda en el navegador. */
export const NAV_COLLAPSED_STORAGE_KEY = "nav-collapsed";

/**
 * Aplica el lado y la compresión guardados antes de pintar (como el modo oscuro), así la barra no salta
 * de lado ni cambia de ancho al cargar.
 */
export const navInitScript = `try{var s=localStorage,r=document.documentElement;if(s.getItem("${NAV_SIDE_STORAGE_KEY}")==="right")r.dataset.navSide="right";if(s.getItem("${NAV_COLLAPSED_STORAGE_KEY}")==="true")r.dataset.navCollapsed="true"}catch(_){}`;
