/**
 * Teléfonos de la app. Uno chileno (9 dígitos, celular o fijo) se guarda y se muestra como "9 1234 5678",
 * sin el +56; uno extranjero, con "+" y el código de su país ("+58 412 1234567"). Los enlaces para llamar
 * y para WhatsApp le agregan el 56 al chileno.
 */

const digits = (phone: string) => phone.replace(/\D/g, "");

/** Dígitos con código de país: al chileno (9 dígitos, sin +) se le agrega el 56. */
function internationalDigits(phone: string): string {
  const all = digits(phone);
  return !phone.trim().startsWith("+") && all.length === 9 ? `56${all}` : all;
}

/** `tel:` con el número completo, ej: "9 1234 5678" → "tel:+56912345678". */
export function telHref(phone: string): string {
  return `tel:+${internationalDigits(phone)}`;
}

/**
 * Chat de WhatsApp, con un mensaje ya escrito si se da `text` (WhatsApp no admite adjuntar una foto en el enlace).
 * Requiere el código de país, ej: "9 1234 5678" → "https://wa.me/56912345678".
 */
export function whatsappHref(phone: string, text?: string): string {
  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${internationalDigits(phone)}${query}`;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/;

/**
 * Correo en minúsculas y sin espacios (en una planilla a veces se cuela uno), o null si no es válido.
 * * Única regla de correo: la usan el login, la carga inicial y la mantención de vecinos.
 */
export function normalizeEmail(value: string): string | null {
  const email = value.replace(/\s+/g, "").toLowerCase();
  return EMAIL.test(email) ? email : null;
}

/** Largo máximo de un teléfono escrito, con código de país y espacios: uno extranjero. */
export const PHONE_INPUT_MAX = 20;

/** "912345678" → "9 1234 5678"; con menos dígitos, lo que haya ("91234" → "9 1234"). */
function groupChilean(value: string): string {
  return [value.slice(0, 1), value.slice(1, 5), value.slice(5, 9)].filter(Boolean).join(" ");
}

/**
 * Formatea el teléfono mientras se escribe, en todos los campos de teléfono de la app: uno chileno queda
 * "9 1234 5678" (si se pega con el 56 adelante, se le quita); uno que empieza con "+" es extranjero y
 * conserva lo escrito (números y espacios). La validación sigue en `normalizePhone`.
 */
export function phoneInput(value: string): string {
  if (value.trim().startsWith("+")) {
    return `+${value
      .trim()
      .slice(1)
      .replace(/[^\d ]/g, "")
      .replace(/ {2,}/g, " ")}`.slice(0, PHONE_INPUT_MAX);
  }
  let all = digits(value).slice(0, 11);
  if (all.length > 9 && all.startsWith("56")) all = all.slice(2);
  return groupChilean(all.slice(0, 9));
}

/**
 * Teléfono chileno como se guarda y se muestra ("9 1234 5678"), desde "912345678", "56912345678" o
 * "+56 9 1234 5678". null si no tiene 9 dígitos después del 56.
 */
export function normalizePhone(value: string): string | null {
  const all = digits(value).replace(/^56(?=\d{9}$)/, "");
  return /^\d{9}$/.test(all) ? groupChilean(all) : null;
}
