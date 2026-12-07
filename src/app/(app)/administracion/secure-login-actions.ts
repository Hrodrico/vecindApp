"use server";

import { after } from "next/server";
import { refresh, revalidatePath } from "next/cache";
import { site } from "@/lib/site";
import { getPeople, getSecureLogins, resetSecureLogin } from "@/lib/data";
import { sendEmail } from "@/lib/email";
import { PROFILE_HREF } from "@/lib/navigation";
import { secureLoginResetEmail } from "@/lib/notifications";
import { canResetSecureLogin, secureLoginText } from "@/lib/residents";
import { getSession } from "@/lib/session";
import type { ResidentFormState } from "@/components/residents/types";
import { STAFF_HREF } from "./personal/view";
import { NEIGHBORS_HREF } from "./vecinos/view";

/**
 * * Restablecer el ingreso seguro de quien perdió el celular: se borran su app de códigos y sus passkeys,
 * * y vuelve a entrar con el código del correo. La administración, a los vecinos; el super administrador, a
 * * todos. Con Supabase, la base lo exige otra vez y lo deja en la auditoría.
 */
export async function resetSecureLoginAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const { resident } = await getSession();
  const person = (await getPeople()).find((p) => p.id === String(formData.get("personId") ?? ""));
  if (!person) return { status: "error", message: "La persona ya no existe. Recarga la página." };
  if (!canResetSecureLogin(resident, person))
    return { status: "error", message: "Tu perfil no puede restablecer el ingreso de esta persona." };

  const removed = secureLoginText((await getSecureLogins())[person.id] ?? { totp: false, passkeys: 0 });
  const result = await resetSecureLogin(person.id);
  if (!result.ok) return { status: "error", message: result.message };

  // * Si no lo pidió, se entera y puede preguntar.
  if (person.email && removed) {
    const content = secureLoginResetEmail({
      communityName: site.name,
      personName: person.name,
      removed,
      url: new URL(PROFILE_HREF, site.url).toString(),
    });
    const to = person.email;
    after(async () => {
      await sendEmail(to, content);
    });
  }
  revalidatePath(NEIGHBORS_HREF, "layout");
  revalidatePath(STAFF_HREF);
  refresh();
  return { status: "success", message: `Ingreso de ${person.name} restablecido` };
}
