import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getCurrentMember } from "@/lib/data";
import { demoMode } from "@/lib/demo-mode";
import { LoginForm } from "@/components/auth/LoginForm";
import { loginAction } from "./actions";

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
          </Suspense>
        </>
      )}
    </main>
  );
}

async function RedirectIfSignedIn() {
  if (await getCurrentMember()) redirect("/");
  return null;
}
