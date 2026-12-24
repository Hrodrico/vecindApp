import type { SystemFiles } from "@/lib/files-types";
import type { ChangeResult } from "@/lib/store/types";
import type { ConciergePasskeyCredential, ConciergePasskeyRequest } from "@/types/content";

export type ExpiredPhoto = { id: string; path: string; thumbPath: string | null };
export type StoredFile = { bucket: string; path: string };

/** Un aviso y el dispositivo al que va: el tipo, nunca nombres ni detalle. */
export type PushDelivery = {
  notificationId: string;
  kind: string;
  letter: boolean;
  named: boolean;
  boothTerm: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

/**
 * * Tareas del sistema: corren sin la sesión de nadie y con todos los permisos (en Supabase, con la clave secreta).
 * ! Solo en el servidor y solo para lo que está aquí. Nunca para leer datos con los que una página o una Server Action
 * ! responde: eso va en `DataStore`, donde la privacidad la da la sesión.
 * * Si el proveedor falla, lanzan un error con su mensaje, salvo las que devuelven `ChangeResult`.
 */
export type SystemTasks = {
  /** Borrar archivos (el cron de fotos). */
  files: SystemFiles;

  // * Cron mensual de fotos (lib/photo-purge.ts).
  getExpiredMaintenancePhotos(limit: number): Promise<ExpiredPhoto[]>;
  /** Olvida los registros de fotos ya borradas. Devuelve cuántas. */
  forgetMaintenancePhotos(ids: string[]): Promise<number>;
  /** Archivos sin registro: restos de una subida o un borrado que se cortó. */
  getOrphanPhotoFiles(limit: number): Promise<StoredFile[]>;

  // * Avisos al celular (lib/push-send.ts).
  getPushDeliveries(notificationIds: string[]): Promise<PushDelivery[]>;
  forgetPushDevices(endpoints: string[]): Promise<void>;

  /**
   * * Huella del conserje: su celular no inició sesión.
   * ! Las dos últimas, solo después de verificar la firma de la huella (ver lib/concierge-passkeys.ts).
   */
  getConciergePasskeyRequest(id: string): Promise<ConciergePasskeyRequest | null>;
  completeConciergePasskeyRegistration(id: string, credential: ConciergePasskeyCredential): Promise<ChangeResult>;
  completeConciergePasskeyVerification(id: string, credentialId: string, signCount: number): Promise<ChangeResult>;
};
