import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { secondFactorPending } from "@/lib/auth";
import { demoMode } from "@/lib/demo-mode";
import { LOGIN_PATH } from "@/lib/session";
import { TotpCodeForm } from "@/components/auth/TotpCodeForm";
import { cancelSecondFactorAction, secondFactorAction } from "../actions";
import { buttonClass } from "@/components/ui/button-styles";
import { KeepScreen, KeptScreen } from "@/components/ui/KeepScreen";

export const metadata: Metadata = {
  title: "Código de la app",
};

/**
 * Segundo paso para quien activó la app de códigos: después del código del correo, el de la app. Hasta
 * ingresarlo, la base no reconoce la sesión.
 */
export default function SecondFactorPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
      <h1 className="text-3xl font-bold tracking-tight">Código de tu app</h1>
      <p className="max-w-md text-muted">
        Activaste la app de códigos: abre Google Authenticator (u otra) y escribe el código de {site.shortName}.
      </p>
      <Suspense fallback={<KeptScreen />}>
        <SecondFactor />
      </Suspense>
    </main>
  );
}

async function SecondFactor() {
  // * Sin el paso pendiente (no inició sesión, ya lo hizo o es el modo demo), aquí no hay nada que hacer.
  if (demoMode) redirect("/");
  if (!(await secondFactorPending())) redirect(LOGIN_PATH);

  return (
    <>
      <TotpCodeForm
        action={secondFactorAction}
        id="totp-code"
        label="Código de 6 dígitos"
        help="Cambia cada 30 segundos: escribe el que se ve ahora."
        submitLabel="Ingresar"
        pendingLabel="Verificando…"
      >
        <KeepScreen />
      </TotpCodeForm>
      <p className="max-w-sm text-sm text-muted">
        ¿Perdiste el celular? Pide a la administración que restablezca tu ingreso: después entras solo con el código del
        correo.
      </p>
      <form action={cancelSecondFactorAction}>
        <button type="submit" className={buttonClass("secondary", "sm")}>
          Usar otro correo
        </button>
      </form>
    </>
  );
}
