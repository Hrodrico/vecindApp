import nodemailer from "nodemailer";
import { site } from "@/lib/site";
import { demoMode } from "@/lib/demo-mode";
import type { EmailContent } from "@/lib/notifications";

/**
 * Envío de los correos de la app por SMTP (el mismo Gmail o servicio que usa Supabase Auth).
 * * Sin SMTP configurado o en modo demo no envía nada: la acción sigue y avisa que no hubo correo.
 * ! Nunca registrar destinatarios ni contenido en logs: son datos personales.
 */

export type EmailResult = "sent" | "skipped" | "failed";

function smtpConfig() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM_ADDRESS } = process.env;
  if (!SMTP_HOST || !EMAIL_FROM_ADDRESS) return null;
  const port = Number(SMTP_PORT ?? 465);
  return {
    transport: {
      host: SMTP_HOST,
      port,
      // * 465 usa TLS desde el inicio; 587 y el Mailpit local (54325) lo negocian después.
      secure: port === 465,
      auth: SMTP_USER && SMTP_PASSWORD ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
    },
    from: { name: site.name, address: EMAIL_FROM_ADDRESS },
  };
}

/** `cc`: copias; `replyTo`: a quién va la respuesta (ej: el vecino que pidió el certificado). */
export type EmailOptions = { cc?: string[]; replyTo?: string };

export async function sendEmail(
  to: string | string[],
  content: EmailContent,
  { cc, replyTo }: EmailOptions = {},
): Promise<EmailResult> {
  const config = smtpConfig();
  if (demoMode || !config) return "skipped";
  try {
    await nodemailer
      .createTransport(config.transport)
      .sendMail({ from: config.from, to, cc: cc?.length ? cc : undefined, replyTo, ...content });
    return "sent";
  } catch (error) {
    // * Solo el código: el mensaje del servidor SMTP puede incluir la dirección del destinatario.
    const code = error instanceof Error && "code" in error ? String(error.code) : "desconocido";
    console.error(`No se pudo enviar un correo (código ${code}).`);
    return "failed";
  }
}
