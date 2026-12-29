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

/**
 * Almacenamiento en Supabase, un archivo por módulo. Cada consulta va con la sesión del usuario, así que RLS decide qué
 * ve: un vecino solo lee las reservas de su vivienda y el personal las de todos. Lo que la app filtra aquí (condominio,
 * vigentes) es para no traer de más, no por seguridad.
 */
export const supabaseStore: DataStore = {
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
