import { moduleHrefs, petHref } from "@/lib/navigation";
import {
  canManageOwnPets,
  petAge,
  petSexLabels,
  petSizeLabels,
  petSpeciesLabel,
  petSearchText,
  petSummary,
  type PetFormFields,
  type PetViewer,
} from "@/lib/pets";
import type { Session } from "@/lib/session";
import { DEFAULT_BOOTH_TERM, boothText, type BoothTerm } from "@/lib/booth-terms";
import { telHref, whatsappHref } from "@/lib/contact";
import {
  PET_NOTICE_DISCRETION,
  petNoticeAnswerLabel,
  petNoticeAnswers,
  petNoticeMessage,
  petNoticeText,
} from "@/lib/pet-notices";
import { householdName, isUnitHolder } from "@/lib/residents";
import { petRemovalReasons } from "@/lib/pet-removals";
import { petReportTitle } from "@/lib/pet-reports";
import type { ImageAsset, Person, Pet, PetNotice, PetRemoval, PetReport, Unit } from "@/types/content";
import type { PetRemovalItem } from "@/components/pets/PetRemovalReview";
import type { PetReportItem } from "@/components/pets/PetReportCard";
import type { PetNoticeItem } from "@/components/pets/PetNoticeCard";
import type { PetCardItem } from "@/components/pets/PetCard";
import type { LostPetItem } from "@/components/pets/LostPetNotice";
import { formatMoment } from "@/lib/datetime";
import { site } from "@/lib/site";

export const PETS_HREF = moduleHrefs.pets;
export const petEditHref = (id: string) => `${petHref(id)}/editar`;

/** Fotos: las sirve src/app/(app)/mascotas/fotos/[id] con la sesión de quien las pide. */
export const petPhotoSrc = (id: string) => `${PETS_HREF}/fotos/${id}`;
export const petThumbSrc = (id: string) => `${petPhotoSrc(id)}/miniatura`;

/**
 * Quién mira, con su relación en cada vivienda. La sesión trae la relación de la vivienda activa; con Supabase,
 * cada vivienda trae además la suya.
 */
export function petViewer({ resident, units }: Session): PetViewer {
  return {
    role: resident.role,
    committeeGrants: resident.committeeGrants,
    units: units.map((unit) => ({
      id: unit.id,
      relation:
        (unit as Unit & { relation?: PetViewer["units"][number]["relation"] }).relation ??
        (unit.id === resident.unitId ? resident.relation : undefined),
    })),
  };
}

export const unitLabelOf = (units: Unit[], unitId: string) => units.find((unit) => unit.id === unitId)?.label ?? unitId;

/** Fotos de la ficha, la principal primero. */
export function petImages(pet: Pet): (ImageAsset & { id: string; thumbSrc: string })[] {
  return pet.photos.map((photo, index) => ({
    id: photo.id,
    src: petPhotoSrc(photo.id),
    thumbSrc: petThumbSrc(photo.id),
    alt: pet.photos.length > 1 ? `Foto ${index + 1} de ${pet.photos.length}: ${pet.name}` : `Foto de ${pet.name}`,
    width: photo.width,
    height: photo.height,
    unoptimized: true as const,
  }));
}

/** Mascota → tarjeta del listado. `withUnit`: en el censo de todo el condominio. */
export function petCardItem(pet: Pet, units: Unit[], now: Date, withUnit = false): PetCardItem {
  const cover = pet.photos[0];
  return {
    id: pet.id,
    href: petHref(pet.id),
    name: pet.name,
    summary: petSummary(pet, now),
    unitLabel: withUnit ? unitLabelOf(units, pet.unitId) : undefined,
    photo: cover ? { src: petThumbSrc(cover.id), alt: `Foto de ${pet.name}` } : undefined,
    photos: petImages(pet).map(({ src, alt, unoptimized, thumbSrc }) => ({ src, alt, unoptimized, thumbSrc })),
    lost: Boolean(pet.lostAt),
  };
}

/** `wide`: ocupa dos columnas siempre (`always`) o solo en el celular (`mobile`). */
export type PetDetail = { label: string; value: string; wide?: "always" | "mobile" };

/**
 * * Datos de la ficha, en el orden en que se leen; solo los que tiene. Nacimiento va a lo ancho, para que
 * * "nov 2022 (4 años y 1 mes)" no baje de línea, y el chip, solo en el celular (sus 15 dígitos no caben en
 * * media fila). Nacimiento va siempre al final; en computador: Color, Registro, Chip y vacuna, y abajo Nacimiento.
 */
export function petDetails(pet: Pet, now: Date): PetDetail[] {
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const birth = pet.birthMonth?.match(/^(\d{4})-(\d{2})$/);
  const age = petAge(pet.birthMonth, now);
  const vaccine = pet.lastVaccineOn?.split("-");
  return [
    { label: "Tipo", value: petSpeciesLabel(pet) },
    pet.breed && { label: "Raza", value: pet.breed },
    pet.sex && { label: "Sexo", value: petSexLabels[pet.sex] },
    pet.size && { label: "Tamaño", value: petSizeLabels[pet.size] },
    pet.color && { label: "Color y señas", value: pet.color },
    pet.nationalRegistry !== undefined && {
      label: "Registro Nacional",
      value: pet.nationalRegistry ? "Inscrita" : "No inscrita",
    },
    pet.chip && { label: "Chip", value: pet.chip, wide: "mobile" },
    vaccine && { label: "Última vacuna", value: `${vaccine[2]}/${vaccine[1]}/${vaccine[0]}` },
    birth && {
      label: "Nacimiento",
      value: `${months[Number(birth[2]) - 1]} ${birth[1]}${age ? ` (${age})` : ""}`,
      wide: "always",
    },
  ].filter((item): item is PetDetail => Boolean(item));
}

/** Ficha → campos del formulario de edición. */
export function petFormFields(pet: Pet): PetFormFields {
  return {
    unitId: pet.unitId,
    name: pet.name,
    species: pet.species,
    speciesOther: pet.speciesOther ?? "",
    sex: pet.sex ?? "",
    size: pet.size ?? "",
    color: pet.color ?? "",
    breed: pet.breed ?? "",
    birthMonth: pet.birthMonth ?? "",
    nationalRegistry: pet.nationalRegistry === undefined ? "" : pet.nationalRegistry ? "yes" : "no",
    chip: pet.chip ?? "",
    lastVaccineOn: pet.lastVaccineOn ?? "",
  };
}

/** Viviendas en las que puede registrar mascotas: la administración, todas; el titular, las suyas. */
export function registrableUnits(viewer: PetViewer, allUnits: Unit[], manageAny: boolean): Unit[] {
  if (manageAny) return allUnits;
  return allUnits.filter((unit) => viewer.units.some((own) => own.id === unit.id && canManageOwnPets(own.relation)));
}

/** Mascota perdida → aviso (inicio y ficha), con a quién avisar si quien la reportó vive ahí. */
export function lostPetItem(pet: Pet, units: Unit[], now: Date): LostPetItem {
  const cover = pet.photos[0];
  return {
    id: pet.id,
    href: petHref(pet.id),
    name: pet.name,
    summary: petSummary(pet, now),
    unitLabel: unitLabelOf(units, pet.unitId),
    photo: cover ? { src: petThumbSrc(cover.id), alt: `Foto de ${pet.name}` } : undefined,
    note: pet.lostNote,
    since: pet.lostAt ? formatMoment(new Date(pet.lostAt), now, site.locale, site.timeZone) : "",
    contact: pet.lostContactName ? { name: pet.lostContactName, phone: pet.lostContactPhone } : undefined,
  };
}

type NoticeContext = {
  units: Unit[];
  now: Date;
  term?: BoothTerm;
  /** Quien mira vive en la casa: puede responder, y ve la tarjeta de la casa aunque además sea del personal. */
  livesThere: boolean;
  /** Quien mira es del personal: ve la casa y cómo cerrarlo; con `people`, también a quién llamar. */
  staff?: { people: Person[] };
  /** En la misma ficha, el título no enlaza. */
  linked?: boolean;
};

/** Aviso a la casa → tarjeta. Se llama a los titulares: el resto de la casa puede ser menor de edad. */
export function petNoticeItem(notice: PetNotice, pet: Pet, context: NoticeContext): PetNoticeItem {
  const { units, now, term = DEFAULT_BOOTH_TERM, livesThere, linked = true } = context;
  // ! El comité también vive ahí: de su propia mascota no ve la hora ni el recordatorio al personal.
  const staff = livesThere ? undefined : context.staff;
  const text = { reason: notice.reason, name: pet.name, note: notice.note };
  const { title, body } = petNoticeText(text);
  const cover = pet.photos[0];
  const since = formatMoment(new Date(notice.createdAt), now, site.locale, site.timeZone);
  return {
    id: notice.id,
    href: linked ? petHref(pet.id) : undefined,
    title: boothText(title, term),
    body: boothText(body, term),
    // ! La casa ve solo el día ("Hoy"): la hora exacta es una pista de quién avisó.
    since: staff ? since : since.split(",")[0],
    photo: cover ? { src: petThumbSrc(cover.id), alt: `Foto de ${pet.name}` } : undefined,
    onWay: notice.onWayName && `${notice.onWayName} va en camino`,
    answers: livesThere
      ? petNoticeAnswers(notice).map((value) => ({
          value,
          label: petNoticeAnswerLabel(value, notice.reason),
          confirm:
            value === "not-ours"
              ? { question: `¿No es ${pet.name}? Se cierra el aviso.`, button: "Sí, no es la mía" }
              : undefined,
        }))
      : undefined,
    staff: staff && {
      unitLabel: unitLabelOf(units, pet.unitId),
      contacts: staff.people
        .filter(
          (person) =>
            person.active &&
            person.memberships.some(({ unitId, relation }) => unitId === pet.unitId && isUnitHolder(relation)),
        )
        .map((person) => ({
          name: householdName(person, staff.people),
          telHref: person.phone && telHref(person.phone),
          whatsappHref:
            person.phone && whatsappHref(person.phone, boothText(petNoticeMessage(person.name, text), term)),
        })),
      closeLabel: notice.reason === "held" ? "Entregada" : "Cerrar aviso",
      reminder: boothText(PET_NOTICE_DISCRETION, term),
    },
  };
}

/** El censo filtrado por un tipo, y el formulario de aviso ya abierto (desde el inicio). */
export const censusHref = (kind: string) => `${PETS_HREF}?tipo=${kind}#censo`;
export const PET_REPORT_HREF = `${PETS_HREF}?avisar=1#avisar-mascota`;

/** Solicitud de baja → lo que ve la administración. */
export function petRemovalItem(request: PetRemoval, now: Date): PetRemovalItem {
  return {
    id: request.id,
    petId: request.petId,
    reason: petRemovalReasons[request.reason],
    note: request.note,
    detail: `${request.requestedBy} · ${formatMoment(new Date(request.createdAt), now, site.locale, site.timeZone)}`,
  };
}

/** Aviso de un vecino → tarjeta para el personal. */
export function petReportItem(report: PetReport, now: Date): PetReportItem {
  const src = `${PETS_HREF}/fotos/aviso/${report.id}`;
  return {
    id: report.id,
    title: petReportTitle(report),
    place: report.place,
    since: formatMoment(new Date(report.createdAt), now, site.locale, site.timeZone),
    photo: report.hasPhoto
      ? { src, thumbSrc: `${src}/miniatura`, alt: "Foto del aviso", unoptimized: true }
      : undefined,
    censusHref: censusHref(report.species === "other" ? "rest" : report.species),
  };
}

/** Texto en el que busca el censo. */
export const petCensusItem = (pet: Pet, units: Unit[], now: Date, notice = false) => ({
  ...petCardItem(pet, units, now, true),
  notice,
  species: pet.species,
  searchText: petSearchText(pet, unitLabelOf(units, pet.unitId)),
  exterior: units.some((unit) => unit.id === pet.unitId && unit.exterior),
});
