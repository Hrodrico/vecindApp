import type { SignInItem } from "./types";

/** Último ingreso; quien aún no entra se destaca, para avisarle o revisar su correo. */
export function SignInText({ signIn }: { signIn: SignInItem }) {
  return (
    <p data-signed-in={signIn.signedIn} className={signIn.signedIn ? "text-sm text-muted" : "text-sm font-semibold"}>
      {signIn.label}
    </p>
  );
}
