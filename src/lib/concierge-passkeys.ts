import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { headers } from "next/headers";
import { site } from "@/lib/site";
import type { ConciergePasskeyCredential, ConciergePasskeyRequest } from "@/types/content";

/**
 * * Huella de cada conserje: una passkey en su propio celular, que identifica al conserje (no a la cuenta de la
 * * caseta, que es compartida). Por eso no pasa por Supabase Auth: la app genera las opciones y verifica la firma con
 * * la llave pública que guardó al registrarla. Solo después de verificarla llama a la base para abrir el turno.
 * *
 * * El celular abre el enlace del QR que muestra la caseta (`/huella/<id>`), sin iniciar sesión: el id es de un solo
 * * uso, vence en 2 minutos y queda amarrado a la cuenta de la caseta que lo pidió.
 */

/** Página que abre el celular del conserje al escanear el QR de la caseta (fuera de la app: no pide sesión). */
export const CONCIERGE_PASSKEY_PATH = "/huella";

export function conciergePasskeyHref(requestId: string): string {
  return `${CONCIERGE_PASSKEY_PATH}/${requestId}`;
}

/** Cada cuánto la caseta pregunta si el conserje ya puso su huella. */
export const PASSKEY_POLL_MS = 2000;

/** Dominio (`rp_id`) y origen de la app: la passkey queda amarrada a ese dominio. */
export type RelyingParty = { id: string; origin: string; name: string };

/**
 * El dominio y el origen salen de la petición (en Vercel, de `x-forwarded-host`), así sirve igual en el dominio de
 * Vercel, en el `.cl` y en local. El navegador del celular firma con el origen real: uno falso no pasa la verificación.
 */
export function relyingParty(host: string | null, proto: string | null, name: string): RelyingParty {
  const hostname = (host ?? "localhost").split(",")[0].trim();
  const id = hostname.replace(/:\d+$/, "");
  const scheme = (proto ?? "").split(",")[0].trim() || (id === "localhost" || id === "127.0.0.1" ? "http" : "https");
  return { id, origin: `${scheme}://${hostname}`, name };
}

/** El dominio con que se abrió la app en esta petición. */
export async function requestRelyingParty(): Promise<RelyingParty> {
  const head = await headers();
  return relyingParty(head.get("x-forwarded-host") ?? head.get("host"), head.get("x-forwarded-proto"), site.shortName);
}

/** Un id de solicitud bien formado (la base revisa el resto). */
export function isPasskeyRequestId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/** El QR ya no sirve: venció, se usó, se apagó la huella o el conserje salió de la lista. */
export const EXPIRED_REQUEST = "Este QR venció o ya se usó. Pide uno nuevo en la caseta.";

const TIMEOUT_MS = 2 * 60_000;

/** ES256 (la de los celulares, iPhone y Android) y RS256 (Windows Hello): las mismas al registrar y al verificar. */
const ALGORITHMS = [-7, -257];

const challengeBytes = (request: ConciergePasskeyRequest) => Buffer.from(request.challenge, "base64url");

/**
 * Opciones para registrar la huella en el celular del conserje. `platform`: la del propio celular (no una llave ni
 * otro equipo). Sin `excludeCredentials`: registrar de nuevo en el mismo celular reemplaza a la anterior.
 */
export function registrationOptions(
  request: ConciergePasskeyRequest,
  rp: RelyingParty,
): Promise<PublicKeyCredentialCreationOptionsJSON> {
  return generateRegistrationOptions({
    rpName: rp.name,
    rpID: rp.id,
    userName: request.name,
    userDisplayName: request.name,
    userID: new TextEncoder().encode(request.conciergeId),
    challenge: challengeBytes(request),
    timeout: TIMEOUT_MS,
    attestationType: "none",
    supportedAlgorithmIDs: ALGORITHMS,
    authenticatorSelection: {
      authenticatorAttachment: "platform",
      residentKey: "preferred",
      userVerification: "required",
    },
  });
}

/** Opciones para identificarse: solo con la huella que registró este conserje. */
export function authenticationOptions(
  request: ConciergePasskeyRequest,
  rp: RelyingParty,
): Promise<PublicKeyCredentialRequestOptionsJSON> {
  return generateAuthenticationOptions({
    rpID: rp.id,
    challenge: challengeBytes(request),
    timeout: TIMEOUT_MS,
    userVerification: "required",
    allowCredentials: request.credential
      ? [{ id: request.credential.id, transports: request.credential.transports }]
      : [],
  });
}

export type PasskeyVerification<T> = { ok: true; value: T } | { ok: false; message: string };

const FAILED = "No pudimos verificar tu huella. Pide un QR nuevo en la caseta.";

/** Verifica el registro: firma, desafío, dominio y que el celular pidió la huella o el bloqueo de pantalla. */
export async function verifyRegistration(
  request: ConciergePasskeyRequest,
  response: RegistrationResponseJSON,
  rp: RelyingParty,
): Promise<PasskeyVerification<ConciergePasskeyCredential>> {
  try {
    const result = await verifyRegistrationResponse({
      response,
      expectedChallenge: request.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
      requireUserVerification: true,
      supportedAlgorithmIDs: ALGORITHMS,
    });
    if (!result.verified) return { ok: false, message: FAILED };
    const { credential } = result.registrationInfo;
    return {
      ok: true,
      value: {
        id: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString("base64url"),
        signCount: credential.counter,
        transports: credential.transports ?? [],
      },
    };
  } catch {
    return { ok: false, message: FAILED };
  }
}

/** Verifica la huella con la llave pública registrada. Devuelve el contador nuevo (detecta una passkey clonada). */
export async function verifyAuthentication(
  request: ConciergePasskeyRequest,
  response: AuthenticationResponseJSON,
  rp: RelyingParty,
): Promise<PasskeyVerification<number>> {
  const credential = request.credential;
  if (!credential || response.id !== credential.id)
    return { ok: false, message: "Esa huella no es la registrada. Usa tu PIN o pide que la quiten." };
  try {
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: request.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
      requireUserVerification: true,
      credential: {
        id: credential.id,
        publicKey: Buffer.from(credential.publicKey, "base64url"),
        counter: credential.signCount,
        transports: credential.transports,
      },
    });
    return result.verified ? { ok: true, value: result.authenticationInfo.newCounter } : { ok: false, message: FAILED };
  } catch {
    return { ok: false, message: FAILED };
  }
}
