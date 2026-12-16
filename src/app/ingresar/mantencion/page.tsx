import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getLoginPasskeyEnabled, isDowntimeKeyValid } from "@/lib/data";
import { demoMode } from "@/lib/demo-mode";
import { LOGIN_PATH } from "@/lib/session";
import { LoginForm } from "@/components/auth/LoginForm";
import { PasskeySignIn } from "@/components/auth/PasskeySignIn";
import { buttonClass } from "@/components/ui/button-styles";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";
import { finishPasskeySignInAction, loginAction, startPasskeySignInAction } from "../actions";
import { enterAsSuperadminAction } from "./actions";

export const metadata: Metadata = {
  title: "Acceso durante la mantención",
};

/**
 * Ingreso del super administrador durante la mantención, con la clave de su enlace (?clave=…, en Administración →
 * Modo mantención). Igual pide su correo o su passkey: si entra otra persona, getSession() la lleva a la página de
 * mantención. Sin una clave vigente, vuelve al ingreso normal.
 */
export default function DowntimeLoginPage({ searchParams }: PageProps<"/ingresar/mantencion">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
      <h1 className="text-3xl font-bold tracking-tight">Acceso durante la mantención</h1>
      <Suspense
        fallback={
          <SkeletonPage>
            <Skeleton className="h-40 w-80" />
          </SkeletonPage>
        }
      >
        <DowntimeLogin searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function DowntimeLogin({ searchParams }: Pick<PageProps<"/ingresar/mantencion">, "searchParams">) {
  const { clave } = await searchParams;
  const key = typeof clave === "string" ? clave : "";
  if (!/^[a-f0-9]{32}$/.test(key) || !(await isDowntimeKeyValid(key))) redirect(LOGIN_PATH);
  if (demoMode) {
    return (
      <form action={enterAsSuperadminAction}>
        <input type="hidden" name="clave" value={key} />
        <button type="submit" className={buttonClass("primary")}>
          Entrar como super administrador
        </button>
      </form>
    );
  }
  return (
    <>
      <p className="max-w-md text-muted">Solo el super administrador puede entrar mientras dure la mantención.</p>
      <LoginForm action={loginAction} />
      {(await getLoginPasskeyEnabled()) && (
        <PasskeySignIn start={startPasskeySignInAction} finish={finishPasskeySignInAction} />
      )}
    </>
  );
}
