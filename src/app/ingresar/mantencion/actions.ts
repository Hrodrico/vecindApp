"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isDowntimeKeyValid } from "@/lib/data";
import { demoMode } from "@/lib/demo-mode";
import { DEMO_ROLE_COOKIE } from "@/lib/session";

/** Modo demo: no hay cuentas; con la clave vigente, el enlace entra como super administrador. */
export async function enterAsSuperadminAction(formData: FormData): Promise<void> {
  if (!demoMode || !(await isDowntimeKeyValid(String(formData.get("clave") ?? "")))) return;
  (await cookies()).set(DEMO_ROLE_COOKIE, "superadmin", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  redirect("/");
}
