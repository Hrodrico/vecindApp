import { z } from "zod";
import { normalizeEmail, normalizePhone } from "@/lib/contact";
import { normalizePlate } from "@/lib/plate";
import { normalizeRut } from "@/lib/rut";

/**
 * Campos que se repiten en varios formularios (visitas, vecinos): el mismo esquema zod valida en el
 * navegador (al salir del campo) y en el servidor, y devuelve el valor ya normalizado.
 */

export const MAX_NAME = 60;

/** Texto obligatorio, ej: "Escribe el nombre." */
export function requiredText(label: string, max = MAX_NAME) {
  return z.string().trim().min(1, `Escribe el ${label}.`).max(max, `Como máximo ${max} caracteres.`);
}

/** RUT con dígito verificador válido, guardado como "12345678-5". */
export const rutSchema = z.string().transform((value, ctx) => {
  const rut = normalizeRut(value);
  if (!rut) {
    ctx.addIssue({ code: "custom", message: "El RUT no es válido. Revisa el número y el dígito verificador." });
    return z.NEVER;
  }
  return rut;
});

/** Patente chilena (o extranjera, con `foreign`), guardada sin guion y en mayúsculas. */
export function plateSchema(foreign: boolean) {
  return z.string().transform((value, ctx) => {
    const plate = normalizePlate(value, { foreign });
    if (!plate) {
      ctx.addIssue({
        code: "custom",
        message: foreign
          ? "Escribe la patente (4 a 8 letras y números)."
          : "La patente no es válida: AAAA-00 o AA-0000 (motos: AAA-00 o AA-000). Si es extranjera, márcalo.",
      });
      return z.NEVER;
    }
    return plate;
  });
}

/** Correo opcional: vacío → undefined; si viene, normalizado o error. */
export const optionalEmailSchema = z.string().transform((value, ctx) => {
  if (!value.trim()) return undefined;
  const email = normalizeEmail(value);
  if (!email) {
    ctx.addIssue({ code: "custom", message: "El correo no es válido (ej: nombre@correo.cl)." });
    return z.NEVER;
  }
  return email;
});

/** Celular chileno opcional: vacío → undefined; si viene, como "+56 9 1234 5678" o error. */
export const optionalMobileSchema = z.string().transform((value, ctx) => {
  if (!value.trim()) return undefined;
  const phone = normalizePhone(value);
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "Escribe un celular de 9 dígitos (ej: 9 1234 5678)." });
    return z.NEVER;
  }
  return phone;
});

/** RUT opcional: vacío → undefined. */
export const optionalRutSchema = z.string().transform((value, ctx) => {
  if (!value.trim()) return undefined;
  const parsed = rutSchema.safeParse(value);
  if (!parsed.success) {
    ctx.addIssue({ code: "custom", message: parsed.error.issues[0]?.message ?? "El RUT no es válido." });
    return z.NEVER;
  }
  return parsed.data;
});
