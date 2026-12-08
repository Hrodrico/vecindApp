import { z } from "zod";
import { normalizeEmail, normalizePhone } from "@/lib/contact";
import { normalizePlate } from "@/lib/plate";
import { normalizeForeignId, normalizeRut } from "@/lib/rut";

/**
 * Campos que se repiten en varios formularios (visitas, vecinos): el mismo esquema zod valida en el
 * navegador (al salir del campo) y en el servidor, y devuelve el valor ya normalizado.
 */

export const MAX_NAME = 60;

/** Lo que dice todo campo obligatorio vacío, en toda la app (también el navegador: `useRequiredField`). */
export const REQUIRED_MESSAGE = "Este campo es requerido";

/** Texto obligatorio. `label` nombra el campo en los otros errores (ej: "El nombre solo lleva letras"). */
export function requiredText(_label: string, max = MAX_NAME) {
  return z.string().trim().min(1, REQUIRED_MESSAGE).max(max, `Como máximo ${max} caracteres.`);
}

/** Opción obligatoria de una lista: vacía, `REQUIRED_MESSAGE`; fuera de la lista, `invalid`. */
export function requiredChoice(isValid: (value: string) => boolean, invalid: string) {
  return z.string().min(1, REQUIRED_MESSAGE).refine(isValid, invalid);
}

/** Opción obligatoria de un conjunto fijo (ej: prioridad): vacía, `REQUIRED_MESSAGE`. */
export function requiredEnum<const T extends readonly [string, ...string[]]>(values: T, invalid: string) {
  return z
    .string()
    .min(1, REQUIRED_MESSAGE)
    .pipe(z.enum(values, { error: invalid }));
}

/**
 * Lo que puede tener el nombre de una persona: letras (con tildes y ñ), espacios, apóstrofo y guion
 * ("María José", "O'Higgins", "Pérez-Cotapos"). Sin números ni otros signos.
 */
const PERSON_NAME = /^[\p{L}\p{M}]+(?:[ '’-]+[\p{L}\p{M}]+)*$/u;

/** Filtra lo que se escribe en un nombre de persona: quita números y signos mientras se escribe. */
export function nameInput(value: string): string {
  return value.replace(/[^\p{L}\p{M} '’-]/gu, "");
}

/** Nombre de una persona obligatorio (visitas, vecinos y personal): solo letras, espacios, apóstrofo y guion. */
export function personNameSchema(label: string, max = MAX_NAME) {
  return requiredText(label, max).regex(PERSON_NAME, `El ${label} solo lleva letras (sin números ni signos).`);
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

/** Celular chileno opcional: vacío → undefined; si viene, como "9 1234 5678" o error. */
export const optionalMobileSchema = z.string().transform((value, ctx) => {
  if (!value.trim()) return undefined;
  const phone = normalizePhone(value);
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "Escribe un celular de 9 dígitos (ej: 9 1234 5678)." });
    return z.NEVER;
  }
  return phone;
});

/** Documento de identidad: RUT chileno o, si es extranjera sin RUT, su pasaporte o documento. */
export type IdentityDocument = { rut?: string; foreignId?: string };

const foreignIdMessage = "Escribe el pasaporte o documento (4 a 20 letras y números).";

/**
 * Documento según la casilla "Es extranjero (sin RUT)": RUT con dígito verificador válido o pasaporte.
 * Con `required` (visitas) no puede ir vacío; sin él (vecinos), vacío es "sin documento".
 */
export function documentSchema(foreign: boolean, required: boolean) {
  return z.string().transform((value, ctx): IdentityDocument => {
    if (!value.trim() && !required) return {};
    if (!value.trim()) {
      ctx.addIssue({ code: "custom", message: REQUIRED_MESSAGE });
      return z.NEVER;
    }
    if (foreign) {
      const foreignId = normalizeForeignId(value);
      if (!foreignId) {
        ctx.addIssue({ code: "custom", message: foreignIdMessage });
        return z.NEVER;
      }
      return { foreignId };
    }
    const parsed = rutSchema.safeParse(value);
    if (!parsed.success) {
      ctx.addIssue({ code: "custom", message: parsed.error.issues[0]?.message ?? "El RUT no es válido." });
      return z.NEVER;
    }
    return { rut: parsed.data };
  });
}
