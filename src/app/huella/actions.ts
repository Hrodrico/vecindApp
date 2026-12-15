"use server";

import {
  authenticationOptions,
  EXPIRED_REQUEST,
  isPasskeyRequestId,
  registrationOptions,
  requestRelyingParty,
  verifyAuthentication,
  verifyRegistration,
} from "@/lib/concierge-passkeys";
import {
  completeConciergePasskeyRegistration,
  completeConciergePasskeyVerification,
  getConciergePasskeyRequest,
} from "@/lib/data";
import { isCredentialJSON, type ChallengeResult } from "@/lib/webauthn";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";

/**
 * * Huella del conserje, en su celular (sin sesión: abrió el enlace del QR de la caseta). Lo único que lo autoriza es
 * * el id del QR, de un solo uso y por 2 minutos; la firma la verifica el servidor antes de tocar la base.
 */

type Options = PublicKeyCredentialCreationOptionsJSON | PublicKeyCredentialRequestOptionsJSON;

async function pendingRequest(id: unknown) {
  if (!isPasskeyRequestId(id)) return null;
  const request = await getConciergePasskeyRequest(id);
  return request?.status === "pending" ? request : null;
}

/** Paso 1: las opciones para el navegador del celular, con el desafío del QR. */
export async function startConciergePasskeyAction(id: string): Promise<ChallengeResult<Options>> {
  const request = await pendingRequest(id);
  if (!request) return { ok: false, message: EXPIRED_REQUEST };
  const rp = await requestRelyingParty();
  const options =
    request.purpose === "register" ? await registrationOptions(request, rp) : await authenticationOptions(request, rp);
  // * Los tipos de la librería y los del navegador describen el mismo JSON.
  return { ok: true, challenge: { challengeId: request.id, options: options as unknown as Options } };
}

/** Paso 2: verifica la firma y, recién entonces, registra la huella o abre el turno en la caseta. */
export async function finishConciergePasskeyAction(id: string, credential: unknown): Promise<{ error?: string }> {
  if (!isCredentialJSON(credential)) return { error: "No pudimos leer tu huella. Inténtalo de nuevo." };
  const request = await pendingRequest(id);
  if (!request) return { error: EXPIRED_REQUEST };
  const rp = await requestRelyingParty();
  if (request.purpose === "register") {
    const verified = await verifyRegistration(request, credential as unknown as RegistrationResponseJSON, rp);
    if (!verified.ok) return { error: verified.message };
    const result = await completeConciergePasskeyRegistration(request.id, verified.value);
    return result.ok ? {} : { error: result.message };
  }
  const response = credential as unknown as AuthenticationResponseJSON;
  const verified = await verifyAuthentication(request, response, rp);
  if (!verified.ok) return { error: verified.message };
  const result = await completeConciergePasskeyVerification(request.id, response.id, verified.value);
  return result.ok ? {} : { error: result.message };
}
