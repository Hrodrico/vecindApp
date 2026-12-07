"use client";

import { useState, useSyncExternalStore } from "react";
import {
  credentialToJSON,
  creationOptionsFromJSON,
  passkeyErrorMessage,
  requestOptionsFromJSON,
  supportsPasskeys,
  type RegistrationChallengeResult,
  type SignInChallengeResult,
} from "@/lib/webauthn";

/** Respuesta del segundo paso: error para mostrar, o nada si salió bien (o si la acción redirigió). */
export type FinishPasskey = (challengeId: string, credential: unknown) => Promise<{ error?: string } | void>;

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

  async function run(): Promise<boolean> {
    setPending(true);
    setError(undefined);
    try {
      const started = await start();
      if (!started.ok) {
        setError(started.message);
        return false;
      }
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
        setError(passkeyErrorMessage(ceremonyError, kind));
        return false;
      }
      if (!credential) {
        setError(passkeyErrorMessage(undefined, kind));
        return false;
      }
      const result = await finish(challengeId, credentialToJSON(credential as PublicKeyCredential));
      if (result?.error) {
        setError(result.error);
        return false;
      }
      return true;
    } finally {
      setPending(false);
    }
  }

  return { run, pending, error };
}
