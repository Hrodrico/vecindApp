"use client";

import { useState, useSyncExternalStore } from "react";
import {
  credentialToJSON,
  creationOptionsFromJSON,
  passkeyErrorMessage,
  requestOptionsFromJSON,
  supportsPasskeys,
  type PasskeyCredential,
  type RegistrationChallengeResult,
  type SignInChallengeResult,
} from "@/lib/webauthn";

/**
 * Respuesta del segundo paso: error para mostrar, o nada si salió bien (o si la acción redirigió). Al
 * registrar, el id de la passkey nueva.
 */
export type FinishPasskey = (
  challengeId: string,
  credential: unknown,
) => Promise<{ error?: string; id?: string } | void>;

/** `credential`: al registrar, la passkey nueva como la conoce el gestor de contraseñas. */
export type CeremonyResult = { ok: true; id?: string; credential?: PasskeyCredential } | { ok: false; error: string };

const noop = () => () => {};

/** Si el navegador sabe usar passkeys (en el servidor, no: el botón aparece al hidratar). */
export function usePasskeySupport(): boolean {
  return useSyncExternalStore(noop, supportsPasskeys, () => false);
}

/**
 * Ceremonia de passkey en tres pasos: el servidor entrega el desafío, el navegador pide la huella o Face ID
 * y el servidor la verifica. Devuelve `run`, si está en curso y el error para mostrar.
 */
export function usePasskeyCeremony(
  kind: "sign-in" | "register",
  start: () => Promise<SignInChallengeResult | RegistrationChallengeResult>,
  finish: FinishPasskey,
) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function run(): Promise<CeremonyResult> {
    setPending(true);
    setError(undefined);
    const fail = (message: string): CeremonyResult => {
      setError(message);
      return { ok: false, error: message };
    };
    try {
      const started = await start();
      if (!started.ok) return fail(started.message);
      const { challengeId, options } = started.challenge;
      let credential: Credential | null;
      try {
        credential =
          kind === "register"
            ? await navigator.credentials.create({
                publicKey: creationOptionsFromJSON(options as PublicKeyCredentialCreationOptionsJSON),
              })
            : await navigator.credentials.get({
                publicKey: requestOptionsFromJSON(options as PublicKeyCredentialRequestOptionsJSON),
              });
      } catch (ceremonyError) {
        return fail(passkeyErrorMessage(ceremonyError, kind));
      }
      if (!credential) return fail(passkeyErrorMessage(undefined, kind));
      const result = await finish(challengeId, credentialToJSON(credential as PublicKeyCredential));
      if (result?.error) return fail(result.error);
      const rpId = kind === "register" ? (options as PublicKeyCredentialCreationOptionsJSON).rp.id : undefined;
      return { ok: true, id: result?.id, credential: rpId ? { credentialId: credential.id, rpId } : undefined };
    } finally {
      setPending(false);
    }
  }

  return { run, pending, error };
}
