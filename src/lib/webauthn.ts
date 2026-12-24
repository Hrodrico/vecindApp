/**
 * * Passkeys (WebAuthn) en el navegador: el proveedor de cuentas entrega las opciones en JSON (binarios en base64url) y
 * * espera la credencial de vuelta en JSON. La ceremonia (huella, Face ID) la hace el navegador; el desafío y
 * * la verificación, el servidor. Sin dependencias: los navegadores nuevos ya traen esta conversión
 * * (`parseCreationOptionsFromJSON`, `toJSON`), pero los iPhone algo antiguos no.
 */

type Json = Record<string, unknown>;

/** Credencial serializada para el proveedor. */
export type CredentialJSON = Json;

/** Desafío del proveedor para la ceremonia: su id (para verificarla) y las opciones para el navegador. */
export type PasskeyChallenge<Options> = { challengeId: string; options: Options };
export type ChallengeResult<Options> =
  { ok: true; challenge: PasskeyChallenge<Options> } | { ok: false; message: string };
export type SignInChallengeResult = ChallengeResult<PublicKeyCredentialRequestOptionsJSON>;
export type RegistrationChallengeResult = ChallengeResult<PublicKeyCredentialCreationOptionsJSON>;

export function base64urlToBuffer(value: string): ArrayBuffer {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function bufferToBase64url(buffer: ArrayBuffer | ArrayBufferView): string {
  const bytes =
    buffer instanceof ArrayBuffer
      ? new Uint8Array(buffer)
      : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Las credenciales permitidas o excluidas traen su id en base64url. */
function credentialDescriptors(
  list: PublicKeyCredentialDescriptorJSON[] | undefined,
): PublicKeyCredentialDescriptor[] | undefined {
  return list?.map((item) => ({
    type: item.type as PublicKeyCredentialType,
    id: base64urlToBuffer(item.id),
    transports: item.transports as AuthenticatorTransport[] | undefined,
  }));
}

/** Opciones para registrar una passkey (`navigator.credentials.create`). */
export function creationOptionsFromJSON(
  json: PublicKeyCredentialCreationOptionsJSON,
): PublicKeyCredentialCreationOptions {
  return {
    ...json,
    challenge: base64urlToBuffer(json.challenge),
    user: { ...json.user, id: base64urlToBuffer(json.user.id) },
    excludeCredentials: credentialDescriptors(json.excludeCredentials),
  } as PublicKeyCredentialCreationOptions;
}

/** Opciones para entrar con una passkey (`navigator.credentials.get`). */
export function requestOptionsFromJSON(json: PublicKeyCredentialRequestOptionsJSON): PublicKeyCredentialRequestOptions {
  return {
    ...json,
    challenge: base64urlToBuffer(json.challenge),
    allowCredentials: credentialDescriptors(json.allowCredentials),
  } as PublicKeyCredentialRequestOptions;
}

/** La credencial que devuelve el navegador, en el JSON que espera Supabase. */
export function credentialToJSON(credential: PublicKeyCredential): Json {
  const response = credential.response;
  const common = {
    id: credential.id,
    rawId: bufferToBase64url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
    clientExtensionResults: credential.getClientExtensionResults(),
  };
  if ("attestationObject" in response) {
    const attestation = response as AuthenticatorAttestationResponse;
    return {
      ...common,
      response: {
        clientDataJSON: bufferToBase64url(attestation.clientDataJSON),
        attestationObject: bufferToBase64url(attestation.attestationObject),
        transports: attestation.getTransports?.() ?? [],
      },
    };
  }
  const assertion = response as AuthenticatorAssertionResponse;
  return {
    ...common,
    response: {
      clientDataJSON: bufferToBase64url(assertion.clientDataJSON),
      authenticatorData: bufferToBase64url(assertion.authenticatorData),
      signature: bufferToBase64url(assertion.signature),
      userHandle: assertion.userHandle ? bufferToBase64url(assertion.userHandle) : undefined,
    },
  };
}

/** Lo mínimo que debe traer una credencial antes de mandarla a Supabase (llega del navegador: no se confía). */
export function isCredentialJSON(value: unknown): value is Json {
  if (!value || typeof value !== "object") return false;
  const credential = value as Json;
  return (
    typeof credential.id === "string" &&
    credential.type === "public-key" &&
    !!credential.response &&
    typeof credential.response === "object"
  );
}

/** Si el navegador sabe usar passkeys. */
export function supportsPasskeys(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential === "function";
}

/** Lo que identifica una passkey para el gestor de contraseñas (el proveedor de cuentas usa otro id). */
export type PasskeyCredential = { credentialId: string; rpId: string };

/**
 * * Avisa al gestor de contraseñas (iCloud, Google…) que una passkey ya no sirve, para que deje de ofrecerla al entrar.
 * ! Solo con una que la persona quitó: si se avisa por error, el gestor esconde o borra una que aún sirve. Por eso no se
 * ! usa al fallar un ingreso: Supabase responde lo mismo si la passkey no existe que si falló la verificación.
 * Los navegadores que no lo permiten siguen igual que antes.
 */
export async function signalRemovedPasskey({ credentialId, rpId }: PasskeyCredential): Promise<void> {
  // * TypeScript aún no trae este método.
  const api = window.PublicKeyCredential as
    { signalUnknownCredential?: (options: PasskeyCredential) => Promise<void> } | undefined;
  if (!api?.signalUnknownCredential) return;
  try {
    await api.signalUnknownCredential({ rpId, credentialId });
  } catch (error) {
    console.warn("No se pudo avisar al gestor de contraseñas:", error);
  }
}

/**
 * Mensaje para la persona cuando la ceremonia falla en el navegador. Cancelar (NotAllowedError) es lo
 * habitual: cerró el diálogo o se acabó el tiempo.
 */
export function passkeyErrorMessage(error: unknown, action: "register" | "sign-in"): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "AbortError")
    return action === "register"
      ? "No se registró la passkey: se canceló o se acabó el tiempo."
      : "Se canceló el ingreso con passkey.";
  if (name === "InvalidStateError") return "Este dispositivo ya tiene una passkey para tu cuenta.";
  if (name === "SecurityError") return "Las passkeys solo funcionan en el dominio de la app.";
  return action === "register"
    ? "No pudimos registrar la passkey. Inténtalo de nuevo."
    : "No pudimos ingresar con la passkey.";
}
