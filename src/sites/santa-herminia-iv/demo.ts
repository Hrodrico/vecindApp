import type { Site } from "@/sites";
import type { DirectoryFile, ParkingRules, Resident, ResidentRole, Unit } from "@/types/content";

/**
 * ! Datos ficticios solo para el modo demo (sin login ni base de datos). Las viviendas y
 * ! residentes reales vendrán de la base de datos; no publicar estos datos como reales.
 */
// * Las últimas 10 casas dan a la calle (exteriores), para ver el filtro del censo de mascotas.
export const units: Unit[] = Array.from({ length: 50 }, (_, i) => ({
  id: `casa-${i + 1}`,
  label: `Casa ${i + 1}`,
  ...(i >= 40 && { exterior: true }),
}));

/**
 * * Perfiles de vecinos con vivienda. En el modo demo el perfil se elige con el selector del header
 * * (cookie demo_role); con Supabase (seed), los E2E entran como estas personas.
 */
const neighborRoles: Partial<Record<number, ResidentRole>> = { 2: "committee", 3: "events" };

// * Algunas casas arrendadas (cada 7), para ver el indicador en la mantención de vecinos.
const isRented = (n: number) => n % 7 === 0;

const neighbors: Resident[] = units.map((unit, i) => ({
  id: `vecino-${i + 1}`,
  name: `Vecino demo ${i + 1}`,
  email: `vecino${i + 1}@demo.invalid`,
  unitId: unit.id,
  role: neighborRoles[i + 1] ?? "resident",
  relation: isRented(i + 1) ? "tenant" : "owner",
  // * El del comité es responsable: la administración puede quitarlo en Administración → Comité.
  ...(neighborRoles[i + 1] === "committee" && { committeeResponsible: true, committeePosition: "president" }),
}));

/**
 * * Algunas casas con dos personas (cónyuges), para pedir el certificado de residencia para otra persona
 * * de la vivienda. Van después de los vecinos: la sesión demo y los E2E toman al primero de cada casa.
 */
const spouses: Resident[] = [33, 44].map((n) => ({
  id: `conyuge-${n}`,
  name: `Cónyuge demo ${n}`,
  email: `conyuge${n}@demo.invalid`,
  unitId: `casa-${n}`,
  role: "resident",
  relation: "owner_spouse",
}));

/** Patentes ficticias (formato chileno AAAA-00): una por casa en las primeras 20. */
/**
 * * Reglas de reserva del modo demo y del seed. Las reales viven en la base (community_settings): se cambian ahí.
 */
export const parkingRules: ParkingRules = { maxHours: 8, maxActivePerUnit: 3, bookingWindowDays: 1, slotMinutes: 60 };

export const vehicles = units.slice(0, 20).map((unit, i) => ({ unitId: unit.id, plate: `DEMO${String(i + 10)}` }));

// * Personal sin vivienda: el modo demo los usa al elegir esos perfiles.
const staff: Resident[] = [
  { id: "conserjeria-demo", name: "Conserjería demo", email: "conserjeria@demo.invalid", role: "concierge" },
  { id: "administracion-demo", name: "Administración demo", email: "administracion@demo.invalid", role: "admin" },
  // * Quien mantiene la app; no necesita vivienda. Los E2E con Supabase entran como él (ej: auditoría).
  { id: "superadmin-demo", name: "Super administrador demo", email: "superadmin@demo.invalid", role: "superadmin" },
];

export const residents: Resident[] = [...neighbors, ...spouses, ...staff];

/** Directorio ficticio: los datos reales nunca se versionan (ver private/<id>/). */
export const directory: DirectoryFile = {
  groups: [
    {
      id: "committee",
      title: "Comité",
      email: "comite@demo.invalid",
      // * Los integrantes salen de las personas con el perfil Comité (y su cargo), no de aquí.
      contacts: [],
    },
    {
      // * Contactos escritos a mano, que la administración edita y ordena (los E2E del directorio los usan).
      id: "stewards",
      title: "Mayordomía",
      contacts: [
        { name: "Mayordoma demo", role: "Mayordoma", phone: "9 0000 0003" },
        { name: "Jardinero demo", role: "Jardinero", phone: "9 0000 0004" },
        { name: "Auxiliar demo", role: "Auxiliar de aseo", phone: "9 0000 0005" },
      ],
    },
    {
      id: "administration",
      title: "Administración",
      contacts: [{ name: "Administrador demo", phone: "9 0000 0001", email: "administracion@demo.invalid" }],
    },
    {
      id: "concierge",
      title: "Conserjería",
      phone: "9 0000 0002",
      contacts: [],
    },
  ],
  bankAccount: {
    holder: "Condominio demo",
    taxId: "11.111.111-1",
    bank: "Banco demo",
    accountType: "Cuenta corriente",
    accountNumber: "000-000-000",
  },
  links: [
    {
      id: "rules",
      label: "Reglamento",
      url: "https://example.com/reglamento",
      description: "Documentos del condominio",
    },
  ],
  notes: [
    {
      id: "residence-certificate",
      title: "Certificado de residencia",
      text: "Pídelo en la app: Solicitudes → Certificado de residencia. Es gratuito.",
    },
  ],
};

/** Solicitudes de mantención ficticias: comunes y de una vivienda, en distintos estados. */
export const maintenance: Site["demo"]["maintenance"] = [
  {
    title: "Luminaria quemada en el pasaje 3",
    description: "Frente a la casa 12, de noche queda oscuro.",
    category: "lighting",
    priority: "urgent",
    scope: "common",
    reporterEmail: "vecino5@demo.invalid",
    status: "open",
  },
  {
    title: "Basurero roto junto a la plaza",
    description: "",
    category: "common-areas",
    priority: "normal",
    scope: "common",
    reporterEmail: "vecino8@demo.invalid",
    status: "in_progress",
    assignee: "Conserjería",
  },
  {
    title: "Humedad en el muro medianero",
    description: "Aparece después de regar el jardín común.",
    category: "water",
    priority: "normal",
    scope: "unit",
    unitId: "casa-7",
    reporterEmail: "vecino7@demo.invalid",
    status: "open",
  },
  {
    title: "Portón de visitas no cierra",
    description: "",
    category: "gates",
    priority: "urgent",
    scope: "common",
    reporterEmail: "conserjeria@demo.invalid",
    status: "resolved",
    assignee: "Portones Demo",
  },
];

/**
 * * Mascotas ficticias: varias por casa (dos perros, tres gatos) y una perdida, para ver el aviso en el inicio.
 * * Chips inventados de 15 dígitos.
 */
export const pets: Site["demo"]["pets"] = [
  {
    unitId: "casa-4",
    name: "Rocco",
    species: "dog",
    sex: "male",
    size: "large",
    color: "Negro",
    breed: "Labrador",
    birthMonth: "2021-03",
    nationalRegistry: true,
    chip: "900000000000001",
  },
  {
    unitId: "casa-4",
    name: "Kira",
    species: "dog",
    sex: "female",
    size: "small",
    color: "Café con blanco",
    birthMonth: "2023-08",
  },
  { unitId: "casa-6", name: "Michi", species: "cat", sex: "female", color: "Gris atigrado", birthMonth: "2020-01" },
  { unitId: "casa-6", name: "Tom", species: "cat", sex: "male", color: "Naranjo" },
  { unitId: "casa-6", name: "Nieve", species: "cat", sex: "female", color: "Blanca", birthMonth: "2024-05" },
  {
    unitId: "casa-9",
    name: "Canela",
    species: "dog",
    sex: "female",
    size: "medium",
    color: "Canela, collar rojo",
    breed: "Mestiza",
    birthMonth: "2022-11",
    nationalRegistry: true,
    chip: "900000000000002",
    lostNote: "Se escapó por el portón de visitas en la mañana.",
  },
  { unitId: "casa-44", name: "Bugs", species: "rabbit", color: "Blanco con orejas grises" },
];

/** Conserjes ficticios de la caseta (conserje de turno): RUT válidos pero inventados. */
export const concierges: Site["demo"]["concierges"] = [
  { rut: "15000001-7", firstName: "Conserje", lastName: "Demo Uno" },
  { rut: "16000002-3", firstName: "Conserje", lastName: "Demo Dos" },
];

/**
 * * Encomiendas de ejemplo en casas que los E2E no usan: una atrasada, una para la cónyuge (el resto de la casa no
 * * la ve), una a nombre de alguien que no vive ahí, una carta certificada y una ya retirada.
 */
export const parcels: Site["demo"]["parcels"] = [
  {
    unitId: "casa-44",
    recipientEmail: "conyuge44@demo.invalid",
    packages: 2,
    courier: "falabella",
    description: "Cajas medianas",
    fragile: true,
    refrigerated: false,
    letter: false,
    daysAgo: 0,
  },
  {
    unitId: "casa-45",
    recipientEmail: "vecino45@demo.invalid",
    packages: 1,
    courier: "mercado-libre",
    description: "Bolsa gris",
    fragile: false,
    refrigerated: false,
    letter: false,
    daysAgo: 6,
  },
  {
    unitId: "casa-46",
    recipientName: "Visita demo",
    packages: 1,
    courier: "other",
    courierOther: "Despacho demo",
    fragile: false,
    refrigerated: true,
    letter: false,
    daysAgo: 0,
  },
  {
    unitId: "casa-1",
    recipientEmail: "vecino1@demo.invalid",
    packages: 1,
    courier: "blue-express",
    description: "Caja chica",
    fragile: false,
    refrigerated: false,
    letter: false,
    daysAgo: 1,
  },
  {
    unitId: "casa-1",
    recipientEmail: "vecino1@demo.invalid",
    packages: 1,
    courier: "starken",
    description: "Sobre acolchado",
    fragile: false,
    refrigerated: false,
    letter: false,
    daysAgo: 9,
    delivered: true,
  },
  {
    unitId: "casa-45",
    recipientEmail: "vecino45@demo.invalid",
    packages: 1,
    courier: "correos-chile",
    fragile: false,
    refrigerated: false,
    letter: true,
    daysAgo: 0,
  },
];

/** Una que se recibe como siempre, una que no se debe recibir y una carta certificada. */
export const expectedParcels: Site["demo"]["expectedParcels"] = [
  {
    personEmail: "vecino45@demo.invalid",
    unitId: "casa-45",
    courier: "paris",
    daysAhead: 1,
    letter: false,
    instruction: "receive",
  },
  {
    personEmail: "conyuge44@demo.invalid",
    unitId: "casa-44",
    courier: "ripley",
    daysAhead: 0,
    letter: false,
    instruction: "reject",
    note: "Compra anulada, pedido 1234",
  },
  {
    personEmail: "vecino1@demo.invalid",
    unitId: "casa-1",
    courier: "correos-chile",
    daysAhead: 3,
    letter: true,
    instruction: "important",
  },
];

/** Avisos ficticios: uno de cada tipo, uno solo para algunas casas y uno que ya pasó. */
export const announcements: Site["demo"]["announcements"] = [
  {
    kind: "works",
    title: "Vienen a medir la luz",
    body: "El técnico pasa casa por casa. Deja libre el acceso al medidor.",
    authorRole: "concierge",
    daysAgo: 0,
    eventInDays: 0,
    fromTime: "10:00",
    toTime: "13:00",
    visibleDays: 0,
  },
  {
    kind: "lost_found",
    title: "Encontramos unas llaves",
    body: "Tienen un llavero rojo. Están en la conserjería.",
    authorRole: "concierge",
    daysAgo: 0,
    visibleDays: 7,
  },
  {
    kind: "notice",
    title: "Asamblea de copropietarios",
    body: "En la sala multiuso. Si no puedes asistir, envía un poder a la administración.",
    authorRole: "admin",
    daysAgo: 1,
    eventInDays: 5,
    fromTime: "19:30",
    visibleDays: 5,
  },
  {
    kind: "works",
    title: "Trabajan en las tapas subterráneas",
    body: "Puede haber ruido frente a tu casa.",
    authorRole: "concierge",
    daysAgo: 0,
    eventInDays: 1,
    fromTime: "09:00",
    visibleDays: 1,
    unitIds: ["casa-1", "casa-2"],
  },
  {
    kind: "service",
    title: "Corte de agua",
    body: "La empresa de agua repara una matriz en la calle.",
    authorRole: "admin",
    daysAgo: 4,
    eventInDays: -4,
    toTime: "18:00",
    visibleDays: -4,
  },
];

/** Avisos rápidos ficticios: lo que la caseta publica una y otra vez. */
export const announcementTemplates: Site["demo"]["announcementTemplates"] = [
  {
    kind: "service",
    title: "Sala de basura cerrada",
    body: "Se llenó: abre mañana, cuando pase el camión. Guarda tus bolsas en casa y no las dejes en el piso.",
    visibleDays: 1,
    push: false,
  },
  {
    kind: "works",
    title: "Fumigación de jardines",
    body: "Mantén a tus mascotas y a los niños lejos de las áreas verdes hasta mañana.",
    visibleDays: 0,
    push: false,
  },
];

/** Libro de novedades ficticio: lo que anota la caseta en sus turnos. */
export const logbook: Site["demo"]["logbook"] = [
  { kind: "novelty", activity: "Recibo el turno sin novedades", hoursAgo: 2 },
  { kind: "novelty", activity: "Monitoreo de CCTV sin observaciones", hoursAgo: 1 },
  {
    kind: "complaint",
    activity: "Ruidos molestos",
    notes: "Vecinos de la casa del lado llaman por música fuerte después de las 23:00. Se habló por citófono.",
    unitId: "casa-14",
    hoursAgo: 10,
  },
  {
    kind: "novelty",
    activity: "Portón vehicular queda abierto",
    notes: "Se cierra a mano y se avisa a la administración para revisar el motor.",
    hoursAgo: 12,
  },
  {
    kind: "complaint",
    activity: "Auto mal estacionado frente al acceso",
    unitId: "casa-7",
    hoursAgo: 30,
    response: "Se habló con la vivienda: no volverá a pasar.",
    closed: true,
  },
];

/** Frases rápidas ficticias del libro de novedades. */
export const logbookPhrases: Site["demo"]["logbookPhrases"] = [
  { text: "Recibo el turno sin novedades" },
  { text: "Entrego el turno sin novedades" },
  { text: "Monitoreo de CCTV sin observaciones" },
  {
    text: "Ronda perimetral sin novedades",
    notes: "Portones cerrados, sala de basura y estacionamientos revisados.",
  },
];
