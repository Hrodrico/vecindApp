import type { DataStore } from "@/lib/store/types";
import { peopleStore } from "./people";
import { settingsStore } from "./settings";
import { maintenanceStore } from "./maintenance";
import { parkingStore } from "./parking";
import { visitorsStore } from "./visitors";
import { privacyStore } from "./privacy";
import { certificatesStore } from "./certificates";
import { indicatorsStore } from "./indicators";
import { wallStore } from "./wall";
import { directoryStore } from "./directory";
import { notificationsStore } from "./notifications";
import { announcementsStore } from "./announcements";
import { logbookStore } from "./logbook";
import { petsStore } from "./pets";
import { parcelsStore } from "./parcels";
import { conciergesStore } from "./concierges";
import { downtimeStore } from "./downtime";

export { demoDefaultResident, demoResidentByUnit, demoStaffMember } from "./demo-data";
export { resetMemoryStore } from "./state";
export { memorySystem } from "./system";

/**
 * Almacenamiento en memoria del modo demo y de los tests, un archivo por módulo. El estado común vive en `state.ts` y
 * los datos con que parte, en `demo-data.ts`.
 */
export const memoryStore: DataStore = {
  ...peopleStore,
  ...settingsStore,
  ...maintenanceStore,
  ...parkingStore,
  ...visitorsStore,
  ...privacyStore,
  ...certificatesStore,
  ...indicatorsStore,
  ...wallStore,
  ...directoryStore,
  ...notificationsStore,
  ...announcementsStore,
  ...logbookStore,
  ...petsStore,
  ...parcelsStore,
  ...conciergesStore,
  ...downtimeStore,
};
