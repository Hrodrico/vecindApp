import { site } from "@/lib/site";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
import { whatsappHref } from "@/lib/contact";
import { dayLabel, formatMoment, localDate } from "@/lib/datetime";
import { formatDocument } from "@/lib/rut";
import { moduleHrefs } from "@/lib/navigation";
import {
  AUTHORIZED_PICKUP,
  closeReasonLabels,
  courierLabel,
  instructionLabels,
  isParcelLate,
  isPreviousHouseholdParcel,
  OTHER_RECIPIENT,
  packagesLabel,
  parcelMessage,
  parcelPickups,
  parcelRecipients,
  parcelSearchText,
  parcelStatusLabels,
  type ParcelViewer,
} from "@/lib/parcels";
import { householdName, isUnitHolder } from "@/lib/residents";
import { can } from "@/lib/roles";
import type { Session } from "@/lib/session";
import { shortName } from "@/lib/wall";
import type { ExpectedParcel, Parcel, Person, Unit } from "@/types/content";
import type {
  ExpectedHint,
  InstructionItem,
  ParcelContact,
  ParcelItem,
  ParcelPersonOption,
} from "@/components/parcels/types";

export const PARCELS_HREF = moduleHrefs.parcels;

/** Quién mira. Con Supabase, RLS ya considera todas sus viviendas; aquí, la activa. */
export function parcelViewer({ resident, unit }: Session): ParcelViewer {
  return {
    id: resident.id,
    holderUnitIds: unit && isUnitHolder(resident.relation) ? [unit.id] : [],
    manager: can(resident, "parcels:manage"),
  };
}

const courierOf = (parcel: Pick<Parcel, "courier" | "courierOther">) =>
  courierLabel(site.parcels.couriers, parcel.courier, parcel.courierOther);

/** "2 paquetes de Falabella". */
export const parcelPackages = (parcel: Pick<Parcel, "packages" | "courier" | "courierOther" | "letter">) =>
  packagesLabel(parcel.packages, courierOf(parcel), parcel.letter);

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
        letter: parcel.letter,
        late,
      }),
      term,
    );
    return {
      name: householdName(person, people),
      message,
      whatsappHref: person.phone ? whatsappHref(person.phone, message) : undefined,
    };
  });
}

type ItemContext = {
  units: Unit[];
  now: Date;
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
  const { units, now, people, conciergeNames, showUnit, term = DEFAULT_BOOTH_TERM } = context;
  const unitLabel = unitLabelOf(units, parcel.unitId);
  const packages = parcelPackages(parcel);
  const late = isParcelLate(parcel, now);
  const by = (conciergeId: string | undefined) => {
    const name = conciergeId && conciergeNames?.[conciergeId];
    return name ? ` · ${name}` : "";
  };
  const { authorized } = parcel;
  // * Nunca estuvo en la caseta: se registró al rechazarla, como lo pidió el vecino.
  const refused = parcel.closeReason === "refused";
  const closedLabel = refused
    ? people
      ? closeReasonLabels.refused
      : boothText("La conserjería no la recibió, como lo pediste", term)
    : parcel.closeReason && closeReasonLabels[parcel.closeReason];
  const recipient = people?.find((person) => person.id === parcel.recipientId);
  const recipientName = recipient && people ? householdName(recipient, people) : shortName(parcel.recipientName);
  // * Un nombre que no es de la casa va tal como lo dice la etiqueta, para reconocer el paquete.
  const outsider = parcel.forHolders ? `${parcel.recipientName} (no es de la casa)` : recipientName;
  return {
    id: parcel.id,
    title: people ? unitLabel : packages,
    subtitle: people ? outsider : parcel.forHolders ? `A nombre de ${parcel.recipientName}` : undefined,
    lines: [
      people && packages,
      parcel.description,
      showUnit && unitLabel,
      !refused && `Llegó: ${moment(parcel.receivedAt, now)}${by(parcel.receivedConciergeId)}`,
      parcel.deliveredAt &&
        `La retiró ${shortName(parcel.deliveredToName ?? "")}: ${moment(parcel.deliveredAt, now)}${by(parcel.deliveredConciergeId)}`,
      parcel.closedAt &&
        `${closedLabel}: ${moment(parcel.closedAt, now)}${refused ? by(parcel.receivedConciergeId) : ""}`,
    ].filter((line): line is string => Boolean(line)),
    fragile: parcel.fragile,
    refrigerated: parcel.refrigerated,
    letter: parcel.letter,
    important: parcel.important,
    late,
    notMine: parcel.status === "pending" && Boolean(parcel.notMineAt),
    previousHousehold: Boolean(people) && isPreviousHouseholdParcel(parcel, people ?? []),
    photo: parcel.photo && {
      src: parcelPhotoHref(parcel.id),
      thumbSrc: `${parcelPhotoHref(parcel.id)}/miniatura`,
      ...parcel.photo,
    },
    status: parcel.status,
    statusLabel: refused ? "No recibida" : parcelStatusLabels[parcel.status],
    authorizedLabel: authorized && `${authorized.name} (${formatDocument(authorized)})`,
    note: parcel.status === "closed" ? parcel.closeNote : parcel.deliveryNote,
    recipientName,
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
          label: householdName(person, people),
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
        name: householdName(person, people),
        holder: isUnitHolder(relation),
      })),
    );
}

/** "Paris, hoy". */
export function expectedLabel(expected: ExpectedParcel, now: Date): string {
  const day = dayLabel(expected.expectedOn, localDate(now, site.timeZone), site.locale);
  return `${courierOf(expected)}, ${day.toLowerCase()}`;
}

/** Lo que pidió el vecino, para su propia lista: "Es importante · Pedido 1234"; nada si se recibe como siempre. */
export function expectedDetail(expected: ExpectedParcel): string | undefined {
  const parts = [
    expected.letter
      ? "Carta certificada"
      : expected.instruction !== "receive" && instructionLabels[expected.instruction].label,
    expected.note,
  ].filter(Boolean);
  return parts.join(" · ") || undefined;
}

/** Indicación de un vecino para toda la caseta, en cualquier turno. */
export function instructionItem(
  expected: ExpectedParcel,
  units: Unit[],
  people: Person[],
  now: Date,
): InstructionItem | null {
  const person = people.find((p) => p.id === expected.personId);
  if (!person) return null;
  return {
    id: expected.id,
    unitLabel: unitLabelOf(units, expected.unitId),
    personName: householdName(person, people),
    detail: `${expected.letter ? "Carta certificada de " : ""}${expectedLabel(expected, now)}`,
    note: expected.note,
    reject: expected.instruction === "reject",
  };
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
    letter: expected.letter,
    instruction: expected.instruction,
    note: expected.note,
    label:
      expected.instruction === "reject"
        ? `${householdName(person, people)} pidió no recibir la de ${expectedLabel(expected, now)}`
        : `${householdName(person, people)} espera una ${expected.letter ? "carta certificada " : expected.instruction === "important" ? "importante " : ""}de ${expectedLabel(expected, now)}`,
  };
}

/** "3 por entregar · 1 atrasada · 1 por revisar · 2 indicaciones de vecinos". */
export function pendingSummary(parcels: Parcel[], now: Date, instructions = 0): string {
  const review = parcels.filter((parcel) => parcel.notMineAt).length;
  const late = parcels.filter((parcel) => !parcel.notMineAt && isParcelLate(parcel, now)).length;
  return [
    parcels.length ? `${parcels.length} por entregar` : "Ninguna por entregar",
    late > 0 && `${late} ${late === 1 ? "atrasada" : "atrasadas"}`,
    review > 0 && `${review} por revisar`,
    instructions > 0 && (instructions === 1 ? "1 indicación de un vecino" : `${instructions} indicaciones de vecinos`),
  ]
    .filter(Boolean)
    .join(" · ");
}
