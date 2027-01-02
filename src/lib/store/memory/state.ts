import { planKeys } from "@/lib/features";
import { defaultRetention } from "@/lib/retention";
import { DEFAULT_CONCIERGE_SETTINGS } from "@/lib/concierges";
import { DEFAULT_BOOTH_TERM } from "@/lib/booth-terms";
import {
  emptyCertificates,
  demoConcierges,
  demoConciergeShifts,
  emptyPrivacy,
  demoPeople,
  demoVehicles,
  demoSignIns,
  demoNotifications,
  demoPets,
  demoAnnouncements,
  demoLogbook,
  demoTemplates,
  demoParcels,
  emptyMaintenance,
  DEFAULT_FREQUENT_LIMIT,
  emptyWall,
  demoUnits,
} from "./demo-data";
import type { Store } from "./state-types";

// * En globalThis para sobrevivir a la recarga de módulos de `next dev`.
const globalStore = globalThis as typeof globalThis & { __comunitaraStore?: Store };

export const store: Store = (globalStore.__comunitaraStore ??= {
  reservations: [],
  visitorEntries: [],
  frequentVisitors: [],
  visitorPasses: [],
  workPermits: [],
  frequentVisitorLimit: DEFAULT_FREQUENT_LIMIT,
  retention: defaultRetention(),
  privacy: emptyPrivacy(),
  certificates: emptyCertificates(),
  wall: emptyWall(),
  disabledToggles: [],
  enabledToggles: [],
  planToggles: [...planKeys],
  people: demoPeople(),
  vehicles: demoVehicles(),
  signIns: demoSignIns(),
  maintenance: emptyMaintenance(),
  notifications: demoNotifications(),
  wallMuted: [],
  indicatorFavorites: {},
  concierges: demoConcierges(),
  conciergeShifts: demoConciergeShifts(),
  conciergePasskeyRequests: [],
  conciergeSettings: { ...DEFAULT_CONCIERGE_SETTINGS },
  boothTerm: DEFAULT_BOOTH_TERM,
  workInsurance: { name: null, emergency: null, phone: null },
  blocked: [],
  units: demoUnits(),
  pets: demoPets(),
  parcels: demoParcels(),
  announcements: demoAnnouncements(),
  logbook: demoLogbook(),
  downtimes: [],
});

// * Un almacenamiento creado antes de agregar visitas o muro (recarga de `next dev`) no los tiene.
store.visitorEntries ??= [];

store.frequentVisitors ??= [];

store.visitorPasses ??= [];

store.workPermits ??= [];

store.frequentVisitorLimit ??= DEFAULT_FREQUENT_LIMIT;

store.retention ??= defaultRetention();

store.privacy ??= emptyPrivacy();

store.certificates ??= emptyCertificates();

store.wall ??= emptyWall();

store.people ??= demoPeople();

store.vehicles ??= demoVehicles();

store.signIns ??= demoSignIns();

store.maintenance ??= emptyMaintenance();

store.enabledToggles ??= [];

store.notifications ??= demoNotifications();

store.wallMuted ??= [];

store.indicatorFavorites ??= {};

store.concierges ??= demoConcierges();

store.conciergeShifts ??= demoConciergeShifts();

store.conciergePasskeyRequests ??= [];

store.conciergeSettings ??= { ...DEFAULT_CONCIERGE_SETTINGS };

store.boothTerm ??= DEFAULT_BOOTH_TERM;

store.workInsurance ??= { name: null, emergency: null, phone: null };

store.blocked ??= [];

store.units ??= demoUnits();

store.pets ??= demoPets();
store.pets.notices ??= [];
store.pets.removals ??= [];
store.pets.reports ??= [];
store.pets.reminders ??= [];

store.parcels ??= demoParcels();

store.announcements ??= demoAnnouncements();

store.announcements.templates ??= demoTemplates();

store.logbook ??= demoLogbook();

store.downtimes ??= [];

// * Solicitudes creadas antes de los apoyos y las preguntas (recarga de `next dev`).
for (const request of store.maintenance.requests) {
  request.supporters ??= [];
  request.comments ??= [];
}

/** Solo para tests: vacía el almacenamiento en memoria. */
export function resetMemoryStore() {
  store.reservations = [];
  store.visitorEntries = [];
  store.frequentVisitors = [];
  store.visitorPasses = [];
  store.workPermits = [];
  store.frequentVisitorLimit = DEFAULT_FREQUENT_LIMIT;
  store.retention = defaultRetention();
  store.privacy = emptyPrivacy();
  store.certificates = emptyCertificates();
  store.wall = emptyWall();
  store.disabledToggles = [];
  store.enabledToggles = [];
  store.directory = undefined;
  store.people = demoPeople();
  store.units = demoUnits();
  store.vehicles = demoVehicles();
  store.maintenance = emptyMaintenance();
  store.parcels = demoParcels();
  store.announcements = demoAnnouncements();
  store.logbook = demoLogbook();
  store.notifications = demoNotifications();
  store.wallMuted = [];
  store.concierges = demoConcierges();
  store.conciergeShifts = [];
  store.conciergePasskeyRequests = [];
  store.conciergeSettings = { ...DEFAULT_CONCIERGE_SETTINGS };
}
