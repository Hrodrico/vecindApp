import sharp from "sharp";
import { boothText } from "@/lib/booth-terms";
import { compactBase64 } from "@/lib/certificates";
import { conciergeCardPdf } from "@/lib/concierge-card-pdf";
import {
  addMonths,
  CONCIERGE_SHIFTS_PERMISSION,
  shiftMonthRange,
  shiftsOfMonth,
  totalsByConcierge,
} from "@/lib/concierge-shifts";
import { canManageConcierges, conciergeKindLabels, conciergeName, conciergeStatusLabels } from "@/lib/concierges";
import {
  getBoothTerm,
  getCertificateIssuer,
  getCertificateLogo,
  getConciergePhoto,
  getConcierges,
  getConciergeSettings,
  getConciergeShiftHistory,
  getContractedToggles,
  getWorkInsurance,
} from "@/lib/data";
import { formatDateValue, formatDuration, formatMonthValue, localDate } from "@/lib/datetime";
import { loadPdfBrand, loadPdfFonts } from "@/lib/pdf-assets";
import { parseReplacement, replacementRows } from "@/lib/replacement";
import { can } from "@/lib/roles";
import { formatRut } from "@/lib/rut";
import { getNow, getSession } from "@/lib/session";
import { site } from "@/lib/site";
import type { Concierge, WorkInsurance } from "@/types/content";
import { conciergeRole, FULL_CARD_PARAM } from "../../view";

const notFound = () => new Response("No encontrada.", { status: 404 });

/**
 * La ficha de un conserje en PDF. La de los vecinos (foto, nombre, cargo y cuándo reemplaza) la descarga o la adjunta a
 * un aviso la gestión; la completa (`?completa=1`: RUN, estado, turnos y emergencias), solo la administración.
 */
export async function GET(request: Request, { params }: RouteContext<"/conserjes/ficha/[id]">) {
  const [{ id }, { resident }, contracted] = await Promise.all([params, getSession(), getContractedToggles()]);
  const query = new URL(request.url).searchParams;
  const full = query.has(FULL_CARD_PARAM);
  const allowed = full ? can(resident, CONCIERGE_SHIFTS_PERMISSION) : canManageConcierges(resident);
  if (!contracted.features.conciergeShift || !allowed) return notFound();
  const concierge = (await getConcierges()).find((item) => item.id === id);
  // * Solo se presenta a los vecinos a quien la administración ya aprobó.
  if (!concierge || (!full && concierge.status !== "approved")) return notFound();

  // * Los datos de la empresa los lee solo la administración: la ficha que baja el comité sale sin ellos.
  const administration = can(resident, CONCIERGE_SHIFTS_PERMISSION);
  const [photo, brand, fonts, term, settings, issuer, logo] = await Promise.all([
    concierge.photo ? getConciergePhoto(id, true) : null,
    loadPdfBrand(),
    loadPdfFonts(),
    getBoothTerm(),
    getConciergeSettings(),
    administration ? getCertificateIssuer() : null,
    administration ? getCertificateLogo() : null,
  ]);
  const { locale, timeZone } = site;
  const period =
    concierge.kind === "replacement" ? parseReplacement(Object.fromEntries(query), settings.shiftTimes) : null;
  const pdf = await conciergeCardPdf({
    title: "Ficha de identificación",
    subtitle: boothText("Personal de conserjería", term),
    name: conciergeName(concierge),
    ...(full && { run: formatRut(concierge.rut) }),
    role: conciergeRole(concierge.kind, term),
    photo: photo && new Uint8Array(await sharp(photo.bytes).jpeg({ quality: 88 }).toBuffer()),
    tables: [
      ...(full ? [{ title: "Antecedentes", rows: await internalRows(concierge, await getNow()) }] : []),
      ...(!full && period
        ? [{ title: "Reemplazo", rows: replacementRows(period, { shiftTimes: settings.shiftTimes, locale, timeZone }) }]
        : []),
      {
        title: "Datos de la comunidad",
        rows: filled([
          ["Comunidad", brand.fullName],
          ["R.U.T. comunidad", full && issuer ? formatRut(issuer.communityRut) : null],
          ["Administración", issuer?.companyName],
          ["Administrador", issuer?.representativeName],
        ]),
      },
      ...(full ? [{ title: "Contactos de emergencia", rows: emergencyRows(await getWorkInsurance()) }] : []),
    ],
    companyLogo: logo && new Uint8Array(Buffer.from(compactBase64(logo.pngBase64), "base64")),
    brand,
    fonts,
    footer: {
      left: [brand.fullName, issuer?.companyName].filter(Boolean).join(" | "),
      right: full ? "Uso administrativo" : "Ante dudas, avisa a la administración",
    },
  });
  return new Response(pdf.slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${full ? "ficha-completa" : "ficha"}.pdf"; filename*=UTF-8''${encodeURIComponent(
        `${full ? "Ficha completa" : "Ficha"} ${conciergeName(concierge)}.pdf`,
      )}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

type Row = { label: string; value: string };
/** Las filas que tienen dato: lo que la administración no ha cargado no aparece. */
const filled = (rows: [string, string | null | undefined][]): Row[] =>
  rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));

/** La mutual del personal y, siempre, el SAMU. */
const emergencyRows = ({ name, emergency, phone }: WorkInsurance): Row[] =>
  filled([
    ["Mutualidad", name],
    ["Emergencias", [emergency && `Mutual: ${emergency}`, "SAMU: 131"].filter(Boolean).join("  |  ")],
    ["Teléfono mutual", phone],
  ]);

/** Lo que solo ve la administración: su estado y sus turnos de este mes y del anterior. */
async function internalRows(concierge: Concierge, now: Date) {
  const { timeZone, locale } = site;
  const current = localDate(now, timeZone).slice(0, 7);
  const months = [current, addMonths(current, -1)];
  const [{ shifts }, { shiftTimes }] = await Promise.all([
    getConciergeShiftHistory({
      from: shiftMonthRange(months[1], timeZone).from.toISOString(),
      to: shiftMonthRange(current, timeZone).to.toISOString(),
    }),
    getConciergeSettings(),
  ]);
  const own = shifts.filter(({ conciergeId }) => conciergeId === concierge.id);
  const worked = (month: string) => {
    const [total] = totalsByConcierge(shiftsOfMonth(own, month, timeZone), { shiftTimes, timeZone, now });
    if (!total) return "Sin turnos";
    const split = shiftTimes.length > 1 ? ` (${total.day} de día y ${total.night} de noche)` : "";
    return `${total.shifts} ${total.shifts === 1 ? "turno" : "turnos"}${split}, ${formatDuration(total.minutes)}`;
  };
  return [
    { label: "Tipo", value: conciergeKindLabels[concierge.kind] },
    { label: "Estado", value: conciergeStatusLabels[concierge.status] },
    { label: "En la app desde", value: formatDateValue(localDate(new Date(concierge.createdAt), timeZone), locale) },
    ...months.map((month) => ({ label: formatMonthValue(month, locale), value: worked(month) })),
  ];
}
