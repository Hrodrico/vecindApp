import type { CredentialJSON, PasskeyChallenge } from "@/lib/webauthn";

/** Por qué no se pudo. El texto para la persona lo pone lib/auth.ts, igual con cualquier proveedor. */
export type AuthFailureReason =
  /** Pidió varios códigos seguidos. */
  | "rate-limited"
  /** El código o el desafío venció (o el código no es el correcto). */
  | "expired"
  /** El correo no está habilitado. `message`: la explicación de la base, si la trae. */
  | "not-allowed"
  /** Falta confirmar con el código de la app de códigos. */
  | "needs-totp"
  | "unknown";

export type AuthFailure = { ok: false; reason: AuthFailureReason; message?: string };
export type AuthOutcome<T = unknown> = ({ ok: true } & T) | AuthFailure;

export type PasskeyItem = { id: string; createdAt: string; lastUsedAt?: string };

/**
 * * Ingreso y sesión: lo que la app necesita de un proveedor de cuentas. Trabaja siempre con la sesión de la petición
 * * (cookies) y la deja guardada al entrar o salir. Renovarla en cada petición es aparte (src/proxy.ts).
 */
export type AuthProvider = {
  /** Envía el código de 6 dígitos. `communityName` va en el correo: solo es texto, no da permisos. */
  requestCode(email: string, communityName: string): Promise<AuthOutcome>;
  verifyCode(email: string, code: string): Promise<AuthOutcome>;
  signOut(): Promise<void>;

  /** Cómo entró: sin sesión, con un paso (código o passkey) o además con la app de códigos. */
  getSessionLevel(): Promise<"none" | "single" | "second-factor">;
  /** ¿La base reconoce la sesión? No, si falta la app de códigos o la cuenta no puede entrar así. null: no se supo. */
  isSessionVerified(): Promise<boolean | null>;

  startPasskeySignIn(): Promise<AuthOutcome<{ challenge: PasskeyChallenge<PublicKeyCredentialRequestOptionsJSON> }>>;
  finishPasskeySignIn(challengeId: string, credential: CredentialJSON): Promise<AuthOutcome>;
  startPasskeyRegistration(): Promise<
    AuthOutcome<{ challenge: PasskeyChallenge<PublicKeyCredentialCreationOptionsJSON> }>
  >;
  finishPasskeyRegistration(challengeId: string, credential: CredentialJSON): Promise<AuthOutcome<{ id: string }>>;
  listPasskeys(): Promise<PasskeyItem[]>;
  deletePasskey(passkeyId: string): Promise<AuthOutcome>;

  /** La app de códigos ya activa (verificada) de la sesión, si tiene. */
  getTotpFactorId(): Promise<string | undefined>;
  /** Empieza a activarla. Lo que quedó a medias antes se descarta. */
  startTotp(issuer: string): Promise<AuthOutcome<{ factorId: string; qrCode: string; secret: string }>>;
  /** Revisa un código: el primero termina de activarla y los demás suben el nivel de la sesión. */
  verifyTotp(factorId: string, code: string): Promise<AuthOutcome>;
  removeTotp(factorId: string): Promise<AuthOutcome>;
};
