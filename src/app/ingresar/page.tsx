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
import { BrandMark } from "@/components/brand/BrandMark";
import { fullCommunityName } from "@/lib/site-name";
import { finishPasskeySignInAction, loginAction, startPasskeySignInAction } from "./actions";

export const metadata: Metadata = {
  title: "Ingresar",
};

export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      {/* * De qué comunidad es la app: su símbolo y, debajo, su nombre completo en el dorado del acento. */}
      <div className="flex flex-col items-center gap-2">
        {site.branding.mark && <BrandMark src={site.branding.mark} className="h-10 w-10 bg-primary" />}
        <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">
          {fullCommunityName(site.kind, site.name)}
        </p>
      </div>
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
          {/* * Qué hacer y qué hacer si no puede: en computador, cada frase en su línea; en el celular, seguidas. */}
          <p className="max-w-md text-muted sm:max-w-xl">
            <span className="sm:block">Escribe tu correo y te enviaremos un código para entrar.</span>{" "}
            <span className="sm:block">¿Tu correo no está registrado? Contacta a la administración.</span>
          </p>
          <LoginForm action={loginAction} />
          {/* * Quien ya inició sesión no necesita este formulario. Lee cookies: va en su propio Suspense. */}
          <Suspense fallback={null}>
            <RedirectIfSignedIn />
            <PasskeyOption />
          </Suspense>
        </>
      )}
      {/* * Como el pie de otras apps: dice para qué es el enlace, sin pedir aceptar nada (el aviso no es un consentimiento). */}
      <p className="mt-4 text-sm text-muted">
        ¿Cómo cuidamos tus datos?{" "}
        <Link href={PRIVACY_PATH} className="font-semibold text-primary underline" target="_blank" rel="noopener">
          Lee el aviso de privacidad
          <span className="sr-only"> (se abre en otra pestaña)</span>
        </Link>
      </p>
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
