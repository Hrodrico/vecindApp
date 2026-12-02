/** Enlaces para contactar desde el celular a partir de un teléfono tal como se muestra. */

const digits = (phone: string) => phone.replace(/\D/g, "");

/** `tel:` con el número completo, ej: "+56 9 1234 5678" → "tel:+56912345678". */
export function telHref(phone: string): string {
  return `tel:${phone.trim().startsWith("+") ? "+" : ""}${digits(phone)}`;
}

/** Chat de WhatsApp; requiere el número con código de país, ej: "+56 9 1234 5678" → "https://wa.me/56912345678". */
export function whatsappHref(phone: string): string {
  return `https://wa.me/${digits(phone)}`;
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

/**
 * Celular chileno como se muestra en la app ("+56 9 1234 5678"), desde "56912345678",
 * "912345678" o "+56 9 1234 5678". null si no tiene 9 dígitos después del 56.
 */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(/\D/g, "").replace(/^56(?=\d{9}$)/, "");
  if (!/^\d{9}$/.test(digits)) return null;
  return `+56 ${digits[0]} ${digits.slice(1, 5)} ${digits.slice(5)}`;
}
