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
