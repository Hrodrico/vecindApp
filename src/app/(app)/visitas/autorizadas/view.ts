import { telHref } from "@/lib/contact";
import { dayLabel, formatMoment, localDate } from "@/lib/datetime";
import { formatPlate } from "@/lib/plate";
import { formatDocument } from "@/lib/rut";
import { site } from "@/lib/site";
import { passCode, passDays, passFullDay, passMessage, passName, passSearchText } from "@/lib/visitor-passes";
import { shortName } from "@/lib/wall";
import type { ExpectedPass } from "@/components/visitors/PassNotice";
import type { VisitorPassItem } from "@/components/visitors/VisitorPassCard";
import type { Person, Unit, VisitorPass } from "@/types/content";

const day = (date: string, now: Date) => dayLabel(date, localDate(now, site.timeZone), site.locale);

/** Los días del formulario: "Hoy", "Mañana", "mié 16 dic"… */
export const passDayOptions = (now: Date) =>
  passDays(localDate(now, site.timeZone)).map((date) => ({ value: date, label: day(date, now) }));

/** Autorización → su tarjeta, para quien la autorizó. */
export function visitorPassItem(pass: VisitorPass, now: Date): VisitorPassItem {
  const fullDay = passFullDay(pass.visitOn, site.locale);
  return {
    id: pass.id,
    name: passName(pass),
    dayLabel: day(pass.visitOn, now),
    detail: [formatDocument(pass), pass.plate ? formatPlate(pass.plate) : "Sin vehículo", pass.phone]
      .filter(Boolean)
      .join(" · "),
    skipCall: pass.skipCall,
    usedLabel: pass.usedAt
      ? `Entró: ${formatMoment(new Date(pass.usedAt), now, site.locale, site.timeZone)}`
      : undefined,
    image: { code: passCode(pass.id), communityName: site.name, name: passName(pass), day: fullDay },
    message: passMessage({ firstName: pass.firstName, day: fullDay, communityName: site.name, plate: pass.plate }),
  };
}

/** Autorización → lo que necesita la caseta, con a quién llamar. */
export function expectedPass(pass: VisitorPass, units: Unit[], people: Person[]): ExpectedPass {
  const unitLabel = units.find((unit) => unit.id === pass.unitId)?.label ?? pass.unitId;
  const author = people.find((person) => person.id === pass.authorizedBy && person.active);
  return {
    id: pass.id,
    unitId: pass.unitId,
    unitLabel,
    firstName: pass.firstName,
    lastName: pass.lastName,
    rut: pass.rut,
    foreignId: pass.foreignId,
    documentLabel: formatDocument(pass) ?? "",
    plate: pass.plate,
    plateLabel: pass.plate && formatPlate(pass.plate),
    phone: pass.phone,
    skipCall: pass.skipCall,
    authorizedBy: author && shortName(author.name),
    callHref: author?.phone ? telHref(author.phone) : undefined,
    searchText: passSearchText(pass, unitLabel),
  };
}
