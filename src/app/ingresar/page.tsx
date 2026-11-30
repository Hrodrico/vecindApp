import type { Metadata } from "next";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Ingresar",
};

// TODO: reemplazar por el formulario de login (correo habilitado + código) cuando se conecte Supabase Auth.
export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
      <h1 className="text-3xl font-bold tracking-tight">Acceso para vecinos</h1>
      <p className="max-w-md text-muted">
        El ingreso con tu correo estará disponible pronto. Si eres residente y necesitas acceso, contacta a la
        administración.
      </p>
    </main>
  );
}
