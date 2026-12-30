import type { ParcelInstruction } from "@/types/content";
import type { ParcelFieldErrors, ParcelFormFields } from "@/lib/parcels";

export type Option = { value: string; label: string };

/** Persona de una casa, para elegirla como destinatario. */
export type ParcelPersonOption = {
  id: string;
  unitId: string;
  name: string;
  /** Titular: recibe el aviso si el nombre de la etiqueta no es de la casa. */
  holder: boolean;
};

/** Encomienda que alguien espera, ya formateada para la caseta. */
export type ExpectedHint = {
  id: string;
  unitId: string;
  personId: string;
  courier: string;
  courierOther?: string;
  letter: boolean;
  instruction: ParcelInstruction;
  note?: string;
  /** "Ana Soto espera una de Paris (mañana)". */
  label: string;
};

/** Lo que un vecino pide a la caseta para una que aún no llega. */
export type InstructionItem = {
  id: string;
  unitLabel: string;
  personName: string;
  /** "Carta certificada de Correos de Chile, mañana". */
  detail: string;
  note?: string;
  /** No recibirla; si no, es importante. */
  reject: boolean;
};

/** A quién se puede avisar por WhatsApp; sin celular, por citófono si el condominio lo usa. */
export type ParcelContact = { name: string; message: string; whatsappHref?: string };

/** Quién la puede retirar. */
export type ParcelPickupOption = {
  /** Id de la persona o `AUTHORIZED_PICKUP`. */
  value: string;
  label: string;
  /** "Destinatario", "Autorizada por Ana · RUT 11.111.111-1". */
  hint?: string;
  recipient: boolean;
};

/** Encomienda ya formateada para mostrarla. */
export type ParcelItem = {
  id: string;
  /** Para la caseta, la casa; para el vecino, los paquetes y la empresa. */
  title: string;
  subtitle?: string;
  /** Datos en líneas aparte: paquetes, descripción, cuándo llegó… */
  lines: string[];
  fragile: boolean;
  refrigerated: boolean;
  letter: boolean;
  important: boolean;
  /** Lleva más días de los previstos sin retirar. */
  late: boolean;
  /** El vecino dijo "No es mío". */
  notMine: boolean;
  /** Para la caseta: es de quien vivía ahí antes y nadie de la casa la puede retirar. */
  previousHousehold?: boolean;
  photo?: { src: string; thumbSrc: string; width: number; height: number };
  status: "pending" | "delivered" | "closed";
  statusLabel: string;
  /** Persona de fuera que la puede retirar: "Rosa Díaz (RUT 11.111.111-1)". */
  authorizedLabel?: string;
  /** Nota de la entrega u observación del cierre. */
  note?: string;
  /** Nombre corto del destinatario, para los textos. */
  recipientName: string;
  /** Solo para la caseta. */
  staff?: {
    fields: Pick<ParcelFormFields, "unitId" | "recipient" | "recipientName">;
    contacts: ParcelContact[];
    pickups: ParcelPickupOption[];
  };
  searchText: string;
};

export type RegisterResult =
  | { status: "success"; message: string; id: string; photoSrc: string; contacts: ParcelContact[] }
  | { status: "error"; message: string; fieldErrors?: ParcelFieldErrors };
