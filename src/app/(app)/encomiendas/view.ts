import { site } from "@/lib/site";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
import { whatsappHref } from "@/lib/contact";
import { dayLabel, formatMoment, localDate } from "@/lib/datetime";
import { formatDocument } from "@/lib/rut";
import { moduleHrefs } from "@/lib/navigation";
import {
  AUTHORIZED_PICKUP,
  closeReasons,
  courierLabel,
  isParcelLate,
  OTHER_RECIPIENT,
  packagesLabel,
  parcelMessage,
  parcelPickups,
  parcelRecipients,
  parcelSearchText,
  parcelStatusLabels,
  type ParcelViewer,
} from "@/lib/parcels";
import { isUnitHolder } from "@/lib/residents";
import { can } from "@/lib/roles";
import type { Session } from "@/lib/session";
import { shortName } from "@/lib/wall";
import type { ExpectedParcel, Parcel, Person, Unit } from "@/types/content";
import type { ExpectedHint, ParcelContact, ParcelItem, ParcelPersonOption } from "@/components/parcels/types";

export const PARCELS_HREF = moduleHrefs.parcels;

/** Quién mira. Con Supabase, RLS ya considera todas sus viviendas; aquí, la activa. */
export function parcelViewer({ resident, unit }: Session): ParcelViewer {
  return {
    id: resident.id,
    holderUnitIds: unit && isUnitHolder(resident.relation) ? [unit.id] : [],
    manager: can(resident.role, "parcels:manage"),
  };
}

const courierOf = (parcel: Pick<Parcel, "courier" | "courierOther">) =>
  courierLabel(site.parcels.couriers, parcel.courier, parcel.courierOther);

/** "2 bultos de Falabella". */
export const parcelPackages = (parcel: Pick<Parcel, "packages" | "courier" | "courierOther">) =>
  packagesLabel(parcel.packages, courierOf(parcel));

const unitLabelOf = (units: Unit[], unitId: string) => units.find((unit) => unit.id === unitId)?.label ?? unitId;

/** Foto de una encomienda: solo la sirve a quien la puede ver. */
export const parcelPhotoHref = (id: string) => `${PARCELS_HREF}/fotos/${id}`;

/**
 * A quién avisar por WhatsApp, con el mensaje escrito. `term`: cómo llama el condominio al personal de la caseta.
 */
export function parcelContacts(parcel: Parcel, people: Person[], late: boolean, term: BoothTerm): ParcelContact[] {
  return parcelRecipients(parcel, people).map((person) => {
    const message = boothText(
      parcelMessage({
        personName: person.name,
        recipientName: parcel.forHolders ? parcel.recipientName : undefined,
        packages: parcelPackages(parcel),
        refrigerated: parcel.refrigerated,
        late,
      }),
      term,
    );
    return {
      name: shortName(person.name),
      message,
      whatsappHref: person.phone ? whatsappHref(person.phone, message) : undefined,
    };
  });
}

type ItemContext = {
  units: Unit[];
  now: Date;
  reminderDays: number;
  /** Solo para la caseta: con ellas, cada encomienda trae a quién avisar y quién la puede retirar. */
  people?: Person[];
  /** Conserje de turno encendido: quién la recibió y la entregó. */
  conciergeNames?: Record<string, string>;
  /** Para el vecino con varias viviendas: de cuál es cada una. */
  showUnit?: boolean;
  term?: BoothTerm;
};

const moment = (iso: string, now: Date) => formatMoment(new Date(iso), now, site.locale, site.timeZone);

/** Encomienda → props de la tarjeta. Con `people` es la vista de la caseta; sin ellas, la del destinatario. */
export function parcelItem(parcel: Parcel, context: ItemContext): ParcelItem {
  const { units, now, reminderDays, people, conciergeNames, showUnit, term = DEFAULT_BOOTH_TERM } = context;
  const unitLabel = unitLabelOf(units, parcel.unitId);
  const packages = parcelPackages(parcel);
  const late = isParcelLate(parcel, now, reminderDays);
  const by = (conciergeId: string | undefined) => {
    const name = conciergeId && conciergeNames?.[conciergeId];
    return name ? ` · ${name}` : "";
  };
  const { authorized } = parcel;
  const outsider = parcel.forHolders ? `${parcel.recipientName} (no es de la casa)` : parcel.recipientName;
  return {
    id: parcel.id,
    title: people ? unitLabel : packages,
    subtitle: people ? outsider : parcel.forHolders ? `A nombre de ${parcel.recipientName}` : undefined,
    lines: [
      people && packages,
      parcel.description,
      showUnit && unitLabel,
      `Llegó: ${moment(parcel.receivedAt, now)}${by(parcel.receivedConciergeId)}`,
      parcel.deliveredAt &&
        `La retiró ${shortName(parcel.deliveredToName ?? "")}: ${moment(parcel.deliveredAt, now)}${by(parcel.deliveredConciergeId)}`,
      parcel.closedAt &&
        parcel.closeReason &&
        `${closeReasons[parcel.closeReason].label}: ${moment(parcel.closedAt, now)}`,
    ].filter((line): line is string => Boolean(line)),
    fragile: parcel.fragile,
    refrigerated: parcel.refrigerated,
    late,
    notMine: parcel.status === "pending" && Boolean(parcel.notMineAt),
    photo: parcel.photo && {
      src: parcelPhotoHref(parcel.id),
      thumbSrc: `${parcelPhotoHref(parcel.id)}/miniatura`,
      ...parcel.photo,
    },
    status: parcel.status,
    statusLabel: parcelStatusLabels[parcel.status],
    authorizedLabel: authorized && `${authorized.name} (${formatDocument(authorized)})`,
    note: parcel.status === "closed" ? parcel.closeNote : parcel.deliveryNote,
    recipientName: shortName(parcel.recipientName),
    staff: people && {
      fields: {
        unitId: parcel.unitId,
        recipient: parcel.recipientId ?? OTHER_RECIPIENT,
        recipientName: parcel.forHolders ? parcel.recipientName : "",
      },
      contacts: parcelContacts(parcel, people, late, term),
      pickups: [
        ...parcelPickups(parcel, people).map((person) => ({
          value: person.id,
          label: person.name,
          hint: person.id === parcel.recipientId ? "Destinatario" : undefined,
          recipient: person.id === parcel.recipientId || parcel.forHolders,
        })),
        ...(authorized
          ? [
              {
                value: AUTHORIZED_PICKUP,
                label: authorized.name,
                hint: `Persona autorizada · ${formatDocument(authorized)}`,
                recipient: false,
              },
            ]
          : []),
      ],
    },
    searchText: parcelSearchText(parcel, unitLabel, courierOf(parcel)),
  };
}

/** Personas que se pueden elegir como destinatario, por casa (alguien con dos casas sale en ambas). */
export function parcelPeople(people: Person[]): ParcelPersonOption[] {
  return people
    .filter((person) => person.active)
    .flatMap((person) =>
      person.memberships.map(({ unitId, relation }) => ({
        id: person.id,
        unitId,
        name: person.name,
        holder: isUnitHolder(relation),
      })),
    );
}

/** "Paris, hoy". */
export function expectedLabel(expected: ExpectedParcel, now: Date): string {
  const day = dayLabel(expected.expectedOn, localDate(now, site.timeZone), site.locale);
  return `${courierOf(expected)}, ${day.toLowerCase()}`;
}

/** "Ana Soto espera una de Paris, mañana": se muestra a la caseta al elegir su casa. */
export function expectedHint(expected: ExpectedParcel, people: Person[], now: Date): ExpectedHint | null {
  const person = people.find((p) => p.id === expected.personId);
  if (!person) return null;
  return {
    id: expected.id,
    unitId: expected.unitId,
    personId: expected.personId,
    courier: expected.courier,
    courierOther: expected.courierOther,
    label: `${shortName(person.name)} espera una de ${expectedLabel(expected, now)}`,
  };
}

/** "3 por entregar · 1 atrasada · 1 por revisar". */
export function pendingSummary(parcels: Parcel[], now: Date, reminderDays: number): string {
  const review = parcels.filter((parcel) => parcel.notMineAt).length;
  const late = parcels.filter((parcel) => !parcel.notMineAt && isParcelLate(parcel, now, reminderDays)).length;
  return [
    parcels.length ? `${parcels.length} por entregar` : "Ninguna por entregar",
    late > 0 && `${late} ${late === 1 ? "atrasada" : "atrasadas"}`,
    review > 0 && `${review} por revisar`,
  ]
    .filter(Boolean)
    .join(" · ");
}
