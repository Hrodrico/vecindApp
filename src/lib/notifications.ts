import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
/**
 * Contenido de los correos de la app (no los de Supabase Auth, que usan supabase/templates).
 * Funciones puras: devuelven asunto, texto y HTML; el envío está en lib/email.ts.
 */

export type EmailContent = { subject: string; text: string; html: string };

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Misma estructura que la plantilla del código de acceso: tablas y estilos en línea (Gmail, Outlook). */
function layout(communityName: string, title: string, paragraphs: string[]): string {
  const body = paragraphs
    .map((p) => `<p style="margin: 0 0 16px; font-size: 16px; line-height: 24px; color: #3f3f46">${p}</p>`)
    .join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f4f5"><tr><td align="center" style="padding: 32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 480px; background-color: #ffffff; border-radius: 16px; border: 1px solid #e4e4e7">
<tr><td style="padding: 32px; font-family: ${font}">
<p style="margin: 0 0 24px; font-size: 14px; font-weight: 700; letter-spacing: 1px; color: #71717a; text-transform: uppercase">${escapeHtml(communityName)}</p>
<h1 style="margin: 0 0 16px; font-size: 22px; line-height: 30px; color: #18181b">${title}</h1>
${body}
</td></tr></table>
<p style="max-width: 480px; margin: 16px auto 0; font-family: ${font}; font-size: 12px; line-height: 18px; color: #71717a">Correo automático: no respondas a este mensaje.</p>
</td></tr></table></body></html>`;
}

/** Aviso al residente cuando conserjería o administración cancela una reserva futura suya. */
export function reservationCancelledByStaffEmail(data: {
  communityName: string;
  residentName: string;
  spotLabel: string;
  /** Ej: "Mañana, 10:00 – 12:00". */
  rangeLabel: string;
  /** Quién la canceló, ej: "Conserjería". */
  cancelledBy: string;
  reason?: string;
  /** Página para volver a reservar. */
  url: string;
  /** Cómo llama el condominio al personal de la caseta (conserje o guardia). */
  term?: BoothTerm;
}): EmailContent {
  const firstName = data.residentName.split(" ")[0];
  const contact = boothText("Si crees que es un error, contacta a la conserjería.", data.term ?? DEFAULT_BOOTH_TERM);
  const subject = `Se canceló tu reserva del ${data.spotLabel}`;
  const reason = data.reason?.trim();

  const text = [
    `Hola ${firstName}:`,
    `${data.cancelledBy} de ${data.communityName} canceló tu reserva del ${data.spotLabel} (${data.rangeLabel}).`,
    reason ? `Motivo: ${reason}` : undefined,
    `${contact} Puedes volver a reservar en ${data.url}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const html = layout(data.communityName, "Se canceló tu reserva", [
    `Hola ${escapeHtml(firstName)}:`,
    `${escapeHtml(data.cancelledBy)} canceló tu reserva del <strong>${escapeHtml(data.spotLabel)}</strong> (${escapeHtml(data.rangeLabel)}).`,
    ...(reason ? [`<strong>Motivo:</strong> ${escapeHtml(reason)}`] : []),
    `${contact} Puedes <a href="${escapeHtml(data.url)}" style="color: #18181b; font-weight: 600">volver a reservar en la app</a>.`,
  ]);

  return { subject, text, html };
}

/**
 * Avisos de mantención: a quien reportó, cuando cambia el estado o la gestión le responde; a la
 * administración, cuando se reporta una urgente. Sin datos de otros vecinos: solo título y estado.
 */
export type MaintenanceNotice =
  | { kind: "status"; statusLabel: string; note?: string }
  | { kind: "reply"; message: string }
  | { kind: "urgent"; placeLabel: string };

export function maintenanceEmail(
  data: { communityName: string; requestTitle: string; url: string } & MaintenanceNotice,
): EmailContent {
  const title = `"${data.requestTitle}"`;
  const { subject, heading, lines } =
    data.kind === "status"
      ? {
          subject: `Tu solicitud de mantención quedó ${data.statusLabel.toLowerCase()}`,
          heading: `Tu solicitud quedó ${data.statusLabel.toLowerCase()}`,
          lines: [`Tu solicitud ${title} quedó ${data.statusLabel.toLowerCase()}.`, data.note?.trim()],
        }
      : data.kind === "reply"
        ? {
            subject: "Te respondieron sobre tu solicitud de mantención",
            heading: "Tienes una respuesta",
            lines: [`La gestión respondió sobre tu solicitud ${title}:`, data.message.trim()],
          }
        : {
            subject: `Mantención urgente: ${data.requestTitle}`,
            heading: "Se reportó un problema urgente",
            lines: [`Se reportó ${title} (${data.placeLabel}) como urgente.`],
          };
  const shown = lines.filter((line): line is string => Boolean(line));
  const text = [...shown, `Míralo en ${data.url}`].join("\n\n");
  const html = layout(data.communityName, escapeHtml(heading), [
    ...shown.map(escapeHtml),
    `<a href="${escapeHtml(data.url)}" style="color: #18181b; font-weight: 600">Ver la solicitud en la app</a>`,
  ]);
  return { subject, text, html };
}

/**
 * Solicitud de certificado de residencia para la administración. `body` es el texto ya armado con la
 * plantilla del condominio (lib/certificates.ts); la respuesta va a quien lo pidió (Reply-To).
 */
export function residenceCertificateEmail(data: {
  communityName: string;
  unitLabel: string;
  body: string;
}): EmailContent {
  const subject = `Solicitud de certificado de residencia · ${data.unitLabel}`;
  const paragraphs = data.body.split("\n\n").map((paragraph) => escapeHtml(paragraph).replaceAll("\n", "<br />"));
  const footer =
    "Enviada desde la app del condominio. Para responder, contesta este correo: le llega a quien la pidió.";
  return {
    subject,
    text: `${data.body}\n\n--\n${footer}`,
    html: layout(data.communityName, "Certificado de residencia", [
      ...paragraphs,
      `<small>${escapeHtml(footer)}</small>`,
    ]),
  };
}

/**
 * Avisos de visitas frecuentes. A la administración: una vivienda pide una visita o una patente (para
 * aprobarla) o quita acceso (baja o patente quitada, que ya rige). A quien la pidió: la respuesta.
 */
export type FrequentVisitorNotice =
  | { kind: "requested"; unitLabel: string; visitorName: string }
  | { kind: "plate-requested"; unitLabel: string; visitorName: string; plate: string }
  | { kind: "removed"; unitLabel: string; visitorName: string }
  | { kind: "plate-removed"; unitLabel: string; visitorName: string; plate: string }
  | { kind: "reviewed"; residentName: string; visitorName: string; approved: boolean; note?: string };

export function frequentVisitorEmail(
  data: FrequentVisitorNotice & { communityName: string; url: string; term?: BoothTerm },
): EmailContent {
  const name = data.visitorName;
  const announce = boothText("desde ya, la conserjería debe anunciarla.", data.term ?? DEFAULT_BOOTH_TERM);
  const link = (label: string) =>
    `<a href="${escapeHtml(data.url)}" style="color: #18181b; font-weight: 600">${escapeHtml(label)}</a>`;
  let subject: string;
  let lines: string[];
  let html: string[];
  switch (data.kind) {
    case "requested":
      subject = `${data.unitLabel} pide una visita frecuente`;
      lines = [`${data.unitLabel} pide agregar a ${name} a sus visitas frecuentes.`, `Revísala en ${data.url}`];
      html = [
        `${escapeHtml(data.unitLabel)} pide agregar a <strong>${escapeHtml(name)}</strong> a sus visitas frecuentes.`,
        `${link("Revisar en la app")} para aprobarla o rechazarla.`,
      ];
      break;
    case "plate-requested":
      subject = `${data.unitLabel} pide una patente para una visita frecuente`;
      lines = [`${data.unitLabel} pide agregar la patente ${data.plate} a ${name}.`, `Revísala en ${data.url}`];
      html = [
        `${escapeHtml(data.unitLabel)} pide agregar la patente <strong>${escapeHtml(data.plate)}</strong> a ${escapeHtml(name)}.`,
        `${link("Revisar en la app")} para aprobarla o rechazarla.`,
      ];
      break;
    case "removed":
      subject = `${data.unitLabel} dio de baja una visita frecuente`;
      lines = [`${data.unitLabel} dio de baja a ${name}: ${announce}`];
      html = [`${escapeHtml(data.unitLabel)} dio de baja a <strong>${escapeHtml(name)}</strong>: ${announce}`];
      break;
    case "plate-removed":
      subject = `${data.unitLabel} quitó una patente de una visita frecuente`;
      lines = [`${data.unitLabel} quitó la patente ${data.plate} de ${name}.`];
      html = [
        `${escapeHtml(data.unitLabel)} quitó la patente <strong>${escapeHtml(data.plate)}</strong> de ${escapeHtml(name)}.`,
      ];
      break;
    case "reviewed": {
      const firstName = data.residentName.split(" ")[0];
      const result = data.approved ? "aprobó" : "rechazó";
      const note = data.note?.trim();
      subject = data.approved ? `Visita frecuente aprobada: ${name}` : `Visita frecuente rechazada: ${name}`;
      lines = [
        `Hola ${firstName}:`,
        `La administración ${result} tu solicitud para ${name}.`,
        ...(note ? [`Nota: ${note}`] : []),
        `Ver tus visitas frecuentes: ${data.url}`,
      ];
      html = [
        `Hola ${escapeHtml(firstName)}:`,
        `La administración <strong>${result}</strong> tu solicitud para ${escapeHtml(name)}.`,
        ...(note ? [`<strong>Nota:</strong> ${escapeHtml(note)}`] : []),
        link("Ver tus visitas frecuentes"),
      ];
      break;
    }
  }
  return { subject, text: lines.join("\n\n"), html: layout(data.communityName, escapeHtml(subject), html) };
}

/** A la administración, solo para que lo sepa: una vivienda autorizó a una empresa que hará un trabajo en la casa. */
export function contractorAuthorizedEmail(data: {
  communityName: string;
  unitLabel: string;
  company: string;
  visitorName: string;
  /** "lunes, 14 de diciembre". */
  day: string;
  term?: BoothTerm;
}): EmailContent {
  const subject = `${data.unitLabel} autorizó a una empresa: ${data.company}`;
  const when = `a cargo de ${data.visitorName}, viene el ${data.day}.`;
  const done = boothText(
    "No tienes que aprobarla: la conserjería llamará a la casa cuando llegue.",
    data.term ?? DEFAULT_BOOTH_TERM,
  );
  return {
    subject,
    text: [`${data.company}, ${when}`, done].join("\n\n"),
    html: layout(data.communityName, escapeHtml(subject), [
      `<strong>${escapeHtml(data.company)}</strong>, ${escapeHtml(when)}`,
      done,
    ]),
  };
}

/** A la administración, solo para que lo sepa: una vivienda registró un permiso por obra y ya rige. */
export function workPermitRequestedEmail(data: {
  communityName: string;
  unitLabel: string;
  spotLabel: string;
  /** "lunes, 14 de diciembre". */
  from: string;
  to: string;
  /** "De 8:00 a 20:00". */
  schedule: string;
  plate: string;
  description: string;
  /** Página para anularlo o extenderlo. */
  url: string;
}): EmailContent {
  const subject = `${data.unitLabel} registró un permiso por obra`;
  const lines = [
    `Usará el ${data.spotLabel} desde el ${data.from} hasta el ${data.to}. ${data.schedule}, patente ${data.plate}.`,
    `Obra: ${data.description}`,
  ];
  return {
    subject,
    text: [
      ...lines,
      `El permiso ya rige: la vivienda declaró que la administración autorizó la obra y el estacionamiento. Si no es así, anúlalo en ${data.url}`,
    ].join("\n\n"),
    html: layout(data.communityName, escapeHtml(subject), [
      ...lines.map(escapeHtml),
      `El permiso ya rige: la vivienda declaró que la administración autorizó la obra y el estacionamiento. Si no es así, puedes <a href="${escapeHtml(data.url)}" style="color: #18181b; font-weight: 600">anularlo en la app</a>.`,
    ]),
  };
}

/** Días ya escritos: "lunes, 14 de diciembre". */
export type WorkPermitChange =
  | { kind: "granted"; from: string; to: string }
  | { kind: "extended"; to: string }
  | { kind: "cancelled"; reason: string };

/** A los titulares: la administración les dio un permiso por obra, lo extendió o lo anuló. */
export function workPermitChangedEmail(
  data: { communityName: string; spotLabel: string; url: string },
  change: WorkPermitChange,
): EmailContent {
  let subject: string;
  let lines: string[];
  switch (change.kind) {
    case "granted":
      subject = "La administración te dio un permiso por obra";
      lines = [`Puedes usar el ${data.spotLabel} desde el ${change.from} hasta el ${change.to}.`];
      break;
    case "extended":
      subject = "Se extendió tu permiso por obra";
      lines = [`Puedes seguir usando el ${data.spotLabel} hasta el ${change.to}.`];
      break;
    case "cancelled":
      subject = "Se anuló tu permiso por obra";
      lines = [`La administración lo anuló: retira tu vehículo del ${data.spotLabel}.`, `Motivo: ${change.reason}`];
      break;
  }
  return {
    subject,
    text: [...lines, `Ver en la app: ${data.url}`].join("\n\n"),
    html: layout(data.communityName, subject, [
      ...lines.map(escapeHtml),
      `<a href="${escapeHtml(data.url)}" style="color: #18181b; font-weight: 600">Ver en la app</a>`,
    ]),
  };
}

/** Cambio que hace una persona en Mi Perfil: celular nuevo o patente agregada o quitada. */
export type ContactChangeNotice =
  { kind: "phone"; phone: string } | { kind: "plate-added"; plate: string } | { kind: "plate-removed"; plate: string };

/**
 * * Aviso de un cambio de Mi Perfil a la administración (y a conserjería, si el condominio lo pide):
 * * reemplaza el correo que hoy escribe el vecino. Lleva solo quién, su vivienda y el dato cambiado.
 */
export function contactChangeEmail(
  data: ContactChangeNotice & { communityName: string; personName: string; unitLabel?: string },
): EmailContent {
  const who = data.unitLabel ?? data.personName;
  const person = data.unitLabel ? `${data.personName} (${data.unitLabel})` : data.personName;
  let subject: string;
  let change: string;
  let changeHtml: string;
  switch (data.kind) {
    case "phone":
      subject = `${who} cambió su celular`;
      change = `cambió su celular a ${data.phone}.`;
      changeHtml = `cambió su celular a <strong>${escapeHtml(data.phone)}</strong>.`;
      break;
    case "plate-added":
      subject = `${who} agregó la patente ${data.plate}`;
      change = `agregó la patente ${data.plate}.`;
      changeHtml = `agregó la patente <strong>${escapeHtml(data.plate)}</strong>.`;
      break;
    case "plate-removed":
      subject = `${who} quitó la patente ${data.plate}`;
      change = `quitó la patente ${data.plate}.`;
      changeHtml = `quitó la patente <strong>${escapeHtml(data.plate)}</strong>.`;
      break;
  }
  const done = "El cambio ya rige en la app. Actualízalo si lo tienes en otra lista.";
  return {
    subject,
    text: [`${person} ${change}`, done].join("\n\n"),
    html: layout(data.communityName, escapeHtml(subject), [`${escapeHtml(person)} ${changeHtml}`, done]),
  };
}

/**
 * * Aviso a quien le restablecieron el ingreso seguro: si no lo pidió, sabe que alguien lo hizo y puede
 * * preguntar. Sin datos de la cuenta: solo qué se borró y cómo volver a configurarlo.
 */
export function secureLoginResetEmail(data: {
  communityName: string;
  personName: string;
  /** Ej: "app de códigos y 1 passkey". */
  removed: string;
  url: string;
}): EmailContent {
  const subject = "Restablecimos tu ingreso seguro";
  const lines = [
    `Hola, ${data.personName}: se borraron tu ${data.removed}.`,
    "Entra con el código que te llega al correo y, si quieres, vuelve a configurarlas en Mi Perfil.",
    "Si no lo pediste, escríbele a la administración.",
  ];
  return {
    subject,
    text: [...lines, data.url].join("\n\n"),
    html: layout(data.communityName, escapeHtml(subject), [
      ...lines.map(escapeHtml),
      `<a href="${escapeHtml(data.url)}">Ir a Mi Perfil</a>`,
    ]),
  };
}

/** Avisos de una encomienda a su destinatario (o a los titulares, si el nombre no es de la casa). */
export type ParcelEmailNotice =
  | { kind: "arrived"; refrigerated: boolean }
  | { kind: "picked-up"; pickedUpBy: string }
  | { kind: "closed"; reason: string }
  | { kind: "refused"; note?: string };

/** ! Uno por persona, nunca con copia a la casa: puede ser un regalo para otro de la misma vivienda. */
export function parcelEmail(
  data: ParcelEmailNotice & {
    communityName: string;
    residentName: string;
    /** Solo si el nombre no es de la casa. */
    recipientName?: string;
    /** "2 paquetes de Falabella". */
    packages: string;
    letter: boolean;
    url: string;
    term?: BoothTerm;
  },
): EmailContent {
  const noun = data.letter ? "carta certificada" : "encomienda";
  const of = (own: string, others: string) =>
    data.recipientName ? `${others} ${noun} de ${data.recipientName}` : `${own} ${noun}`;
  let subject: string;
  let detail: string;
  switch (data.kind) {
    case "arrived":
      subject = data.recipientName
        ? `Llegó una ${noun} a nombre de ${data.recipientName}`
        : `Llegó una ${noun} para ti`;
      detail = data.letter
        ? "Puede tener plazos: retírala pronto en la conserjería."
        : data.refrigerated
          ? "Es refrigerada: retírala pronto en la conserjería."
          : "Puedes pasar a retirarla a la conserjería.";
      break;
    case "picked-up":
      subject = `${data.pickedUpBy} retiró ${of("tu", "la")}`;
      detail = "Si no lo esperabas, avisa a la conserjería.";
      break;
    case "closed":
      subject = `${of("Tu", "La")} se cerró sin entregar`;
      detail = data.reason;
      break;
    case "refused":
      subject = boothText(`La conserjería no recibió ${of("tu", "la")}`, data.term ?? DEFAULT_BOOTH_TERM);
      detail = [data.note, "La rechazó, como lo pediste."].filter(Boolean).join(". ");
      break;
  }
  detail = boothText(detail, data.term ?? DEFAULT_BOOTH_TERM);
  const firstName = data.residentName.split(" ")[0];
  return {
    subject,
    text: [`Hola ${firstName}:`, `${subject}: ${data.packages}.`, detail, `Ver tus encomiendas: ${data.url}`].join(
      "\n\n",
    ),
    html: layout(data.communityName, escapeHtml(subject), [
      `Hola ${escapeHtml(firstName)}:`,
      `<strong>${escapeHtml(data.packages)}</strong>. ${escapeHtml(detail)}`,
      `<a href="${escapeHtml(data.url)}" style="color: #18181b; font-weight: 600">Ver tus encomiendas</a>`,
    ]),
  };
}
