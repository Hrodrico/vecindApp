import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { secondFactorPending } from "@/lib/auth";
import { getCurrentMember, getDowntime, getLoginPasskeyEnabled } from "@/lib/data";
import { DOWNTIME_PATH, isDowntimeActive } from "@/lib/downtime";
import { SECOND_FACTOR_PATH } from "@/lib/session";
import { PRIVACY_PATH } from "@/lib/privacy";
import { PasskeySignIn } from "@/components/auth/PasskeySignIn";
import { demoMode } from "@/lib/demo-mode";
import { LoginForm } from "@/components/auth/LoginForm";
import { finishPasskeySignInAction, loginAction, startPasskeySignInAction } from "./actions";

export const metadata: Metadata = {
  title: "Ingresar",
};

export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
      <h1 className="text-3xl font-bold tracking-tight">Acceso para vecinos</h1>
      {demoMode ? (
        <p className="max-w-md text-muted">
          Estás en el modo demo: no necesitas ingresar.{" "}
          <Link href="/" className="font-semibold text-primary underline">
            Ir a la app
          </Link>
        </p>
      ) : (
        <>
          <p className="max-w-md text-muted">
            Escribe tu correo y te enviaremos un código para entrar. Si eres residente y tu correo no está habilitado,
            contacta a la administración.
          </p>
          <LoginForm action={loginAction} />
          {/* * Quien ya inició sesión no necesita este formulario. Lee cookies: va en su propio Suspense. */}
          <Suspense fallback={null}>
            <RedirectIfSignedIn />
            <PasskeyOption />
          </Suspense>
        </>
      )}
      <Link href={PRIVACY_PATH} className="mt-4 text-sm text-muted underline" target="_blank" rel="noopener">
        Aviso de privacidad
        <span className="sr-only"> (se abre en otra pestaña)</span>
      </Link>
    </main>
  );
}

async function RedirectIfSignedIn() {
  if (await getCurrentMember()) redirect("/");
  // * En mantención nadie más inicia sesión: el super administrador entra por su enlace (/ingresar/mantencion).
  if (isDowntimeActive(await getDowntime(), new Date(), site.timeZone)) redirect(DOWNTIME_PATH);
  // * Entró con el código del correo pero le falta el de la app: sigue ahí.
  if (await secondFactorPending()) redirect(SECOND_FACTOR_PATH);
  return null;
}

/** "Entrar con huella o Face ID", si el condominio encendió las passkeys. */
async function PasskeyOption() {
  if (!(await getLoginPasskeyEnabled())) return null;
  return <PasskeySignIn start={startPasskeySignInAction} finish={finishPasskeySignInAction} />;
}
