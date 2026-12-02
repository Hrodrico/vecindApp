"use server";

import { cookies } from "next/headers";
import { setFlash } from "@/lib/flash";
import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { site } from "@/lib/site";
import {
  addWallComment,
  addWallPhoto,
  createUpcomingEvent,
  createWallPost,
  createWallTag,
  deleteUpcomingEvent,
  deleteWallTag,
  deleteWallComment,
  deleteWallPhotos,
  deleteWallPost,
  getEnabledModules,
  getWallCommentAuthorId,
  getWallPostAuthorId,
  getWallTagUsage,
  getWallPost,
  getWallTags,
  publishWallPost,
  reorderWallPhotos,
  setWallLike,
  updateWallPost,
  updateWallTag,
  type WallWriter,
} from "@/lib/data";
import { moduleHrefs, WALL_TAGS_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getSession, type Session } from "@/lib/session";
import { DISMISSED_EVENTS_COOKIE, parseComment, parsePost, parseTagName, parseUpcomingEvent } from "@/lib/wall";
import { isPhotoOrder, nextPhotoSortOrder, photosOfPost, validatePhoto } from "@/lib/photos";
import type { FormState } from "@/components/wall/types";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;

async function wallSession(): Promise<Session | null> {
  const [session, modules] = await Promise.all([getSession(), getEnabledModules()]);
  return modules.wall ? session : null;
}

function writer({ resident, unit }: Session): WallWriter {
  return {
    author: { id: resident.id, name: resident.name, role: resident.role, unitLabel: unit?.label },
    unitId: unit?.id,
  };
}

/** Agregar, quitar y ordenar fotos: su autor (si aún publica) o la moderación. */
function canManagePhotos({ resident }: Session, authorId: string): boolean {
  return (authorId === resident.id && can(resident.role, "wall:publish")) || can(resident.role, "wall:moderate");
}

const off: FormState = { status: "error", message: "El muro está desactivado por la administración." };
const forbidden: FormState = { status: "error", message: "Tu perfil no puede hacer esto en el muro." };

/**
 * Publicar va en tres pasos, porque las fotos viajan de a una (cada una ya comprimida en el
 * celular): se crea un borrador, se sube cada foto y al final se publica. Así ninguna petición
 * supera el límite de tamaño y una foto fallida no deja la publicación a medias a la vista.
 */
export async function startWallPostAction(fields: {
  title: string;
  body: string;
  tagId: string;
  photoCount: number;
}): Promise<FormState & { postId?: string }> {
  const session = await wallSession();
  if (!session) return off;
  if (!can(session.resident.role, "wall:publish")) return forbidden;
  if (!Number.isInteger(fields.photoCount) || fields.photoCount < 0 || fields.photoCount > site.wall.maxPhotosPerPost) {
    return { status: "error", message: `Puedes subir hasta ${site.wall.maxPhotosPerPost} fotos por publicación.` };
  }
  const parsed = parsePost(fields, await getWallTags());
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const postId = await createWallPost(parsed.input, writer(session));
  return { status: "success", message: "", postId };
}

/** Recibe una foto ya comprimida y la valida de nuevo: tipo real, dimensiones y peso. */
export async function uploadWallPhotoAction(formData: FormData): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  if (!can(session.resident.role, "wall:publish")) return forbidden;
  const postId = String(formData.get("postId") ?? "");
  const sortOrder = Number(formData.get("sortOrder"));
  const file = formData.get("photo");
  if (
    !(file instanceof Blob) ||
    !Number.isInteger(sortOrder) ||
    sortOrder < 0 ||
    sortOrder >= site.wall.maxPhotosPerPost
  ) {
    return { status: "error", message: "La foto no llegó bien. Inténtalo de nuevo." };
  }
  // * Solo a un borrador propio (con Supabase, RLS lo vuelve a exigir).
  if ((await getWallPostAuthorId(postId)) !== session.resident.id) return forbidden;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const photo = validatePhoto(bytes, site.wall);
  if (!photo.ok) return { status: "error", message: photo.message };
  await addWallPhoto(postId, {
    bytes,
    type: photo.info.type,
    width: photo.info.width,
    height: photo.info.height,
    sortOrder,
  });
  return { status: "success", message: "" };
}

export async function publishWallPostAction(postId: string): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  if ((await getWallPostAuthorId(postId)) !== session.resident.id) return forbidden;
  await publishWallPost(postId);
  refresh();
  return { status: "success", message: "Publicado en el muro." };
}

/** Si falla la subida de las fotos, el borrador se descarta para no dejar restos. */
export async function discardWallDraftAction(postId: string): Promise<void> {
  const session = await wallSession();
  if (!session || (await getWallPostAuthorId(postId)) !== session.resident.id) return;
  await deleteWallPost(postId);
}

/**
 * Edita título, texto y etiqueta de una publicación. Solo su autor: la moderación puede borrar,
 * pero no escribir a nombre de otro (la publicación muestra el nombre del autor).
 */
export async function updateWallPostAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  if (!can(session.resident.role, "wall:publish")) return forbidden;
  const postId = String(formData.get("id") ?? "");
  const post = await getWallPost(postId, session.resident.id);
  if (!post || post.author.id !== session.resident.id)
    return { status: "error", message: "Solo quien la publicó puede editarla." };
  const parsed = parsePost(
    {
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
      tagId: String(formData.get("tagId") ?? ""),
    },
    await getWallTags(),
    post.tagId,
  );
  if (!parsed.ok) return { status: "error", message: parsed.message };
  await updateWallPost(postId, parsed.input);
  revalidatePath(moduleHrefs.wall, "layout");
  // * Vuelve a la publicación: el aviso se muestra allá (el formulario de edición desaparece).
  await setFlash("Cambios guardados.");
  redirect(`${moduleHrefs.wall}/${postId}`);
}

/**
 * Quita una o varias fotos de una publicación, ej: cuando una familia pide sacar las de su hijo o hija.
 * Su autor o la moderación (comité y administración), igual que borrar la publicación.
 */
export async function deleteWallPhotosAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  const post = await getWallPost(String(formData.get("postId") ?? ""), session.resident.id);
  if (!post) return { status: "error", message: "La publicación ya no existe." };
  if (!canManagePhotos(session, post.author.id)) return forbidden;
  const photoIds = photosOfPost(post.photos, formData.getAll("photoId").map(String));
  if (!photoIds.length) return { status: "error", message: "Marca al menos una foto." };
  await deleteWallPhotos(photoIds);
  // * También la portada de la tarjeta en la grilla del muro.
  revalidatePath(moduleHrefs.wall, "layout");
  refresh();
  return { status: "success", message: photoIds.length === 1 ? "Foto quitada." : `${photoIds.length} fotos quitadas.` };
}

/**
 * Cambia el orden de las fotos, ej: se subieron desordenadas y se quiere el orden en que pasó el
 * evento. Recibe cada `photoId` en el orden nuevo. Su autor o la moderación.
 */
export async function reorderWallPhotosAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  const post = await getWallPost(String(formData.get("postId") ?? ""), session.resident.id);
  if (!post) return { status: "error", message: "La publicación ya no existe." };
  if (!canManagePhotos(session, post.author.id)) return forbidden;
  const order = formData.getAll("photoId").map(String);
  if (!isPhotoOrder(post.photos, order)) {
    return {
      status: "error",
      message: "Las fotos cambiaron mientras ordenabas. Recarga la página e inténtalo de nuevo.",
    };
  }
  await reorderWallPhotos(post.id, order);
  revalidatePath(moduleHrefs.wall, "layout");
  refresh();
  return { status: "success", message: "Orden guardado." };
}

/**
 * Agrega una foto (ya comprimida) a una publicación publicada, ej: si su autor olvidó una.
 * Su autor o la moderación, igual que quitarlas. Las fotos llegan de a una, como al publicar.
 */
export async function addWallPhotoAction(formData: FormData): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  const postId = String(formData.get("postId") ?? "");
  const file = formData.get("photo");
  if (!(file instanceof Blob)) return { status: "error", message: "La foto no llegó bien. Inténtalo de nuevo." };
  const post = await getWallPost(postId, session.resident.id);
  if (!post) return { status: "error", message: "La publicación ya no existe." };
  if (!canManagePhotos(session, post.author.id)) return forbidden;
  if (post.photos.length >= site.wall.maxPhotosPerPost) {
    return { status: "error", message: `La publicación ya tiene el máximo de ${site.wall.maxPhotosPerPost} fotos.` };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const photo = validatePhoto(bytes, site.wall);
  if (!photo.ok) return { status: "error", message: photo.message };
  await addWallPhoto(postId, {
    bytes,
    type: photo.info.type,
    width: photo.info.width,
    height: photo.info.height,
    sortOrder: nextPhotoSortOrder(post.photos),
  });
  // * También la portada y el contador de fotos de la tarjeta en la grilla del muro.
  revalidatePath(moduleHrefs.wall, "layout");
  refresh();
  return { status: "success", message: "" };
}

/** Borra una publicación: su autor o la moderación (comité y administración). */
export async function deleteWallPostAction(formData: FormData): Promise<void> {
  const session = await wallSession();
  if (!session) return;
  const postId = String(formData.get("id") ?? "");
  const authorId = await getWallPostAuthorId(postId);
  if (authorId === null) return;
  if (authorId !== session.resident.id && !can(session.resident.role, "wall:moderate")) return;
  await deleteWallPost(postId);
  // * Se borra desde su propia página: se vuelve al muro, donde se muestra el aviso.
  revalidatePath(moduleHrefs.wall);
  await setFlash("Publicación borrada.");
  redirect(moduleHrefs.wall);
}

export async function setWallLikeAction(formData: FormData): Promise<void> {
  const session = await wallSession();
  if (!session) return;
  await setWallLike(String(formData.get("postId") ?? ""), session.resident.id, formData.get("liked") === "true");
  refresh();
}

/** Todos los perfiles comentan. Se publica al tiro: la moderación es después. */
export async function addWallCommentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  const parsed = parseComment(String(formData.get("body") ?? ""));
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const postId = String(formData.get("postId") ?? "");
  if ((await getWallPostAuthorId(postId)) === null) return { status: "error", message: "La publicación ya no existe." };
  await addWallComment(postId, parsed.body, writer(session));
  refresh();
  return { status: "success", message: "Comentario publicado." };
}

/** Borra un comentario: su autor (si se equivocó) o la moderación (si es ofensivo). */
export async function deleteWallCommentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  const commentId = String(formData.get("id") ?? "");
  const authorId = await getWallCommentAuthorId(commentId);
  if (authorId === null) return { status: "error", message: "El comentario ya no existe." };
  if (authorId !== session.resident.id && !can(session.resident.role, "wall:moderate")) return forbidden;
  await deleteWallComment(commentId);
  refresh();
  return { status: "success", message: "Comentario borrado." };
}

/**
 * ! revalidatePath y no solo refresh(): con refresh() el mantenedor no mostraba las etiquetas nuevas
 * ! ni los nombres cambiados (sí los cambios de estado). Revalida también el muro, que las muestra.
 */
function refreshTags() {
  revalidatePath(WALL_TAGS_HREF);
  revalidatePath(moduleHrefs.wall);
}

/**
 * Mantenedor de etiquetas (comité, administración y encargado de eventos): crear, renombrar, activar,
 * desactivar o eliminar. Desactivar la quita de las publicaciones nuevas y las antiguas la conservan;
 * eliminar deja sin etiqueta a las publicaciones que la usaban.
 */
export async function manageWallTagAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  if (!can(session.resident.role, "wall:publish")) return forbidden;
  const tags = await getWallTags();
  if (formData.get("intent") === "create") {
    const parsed = parseTagName(String(formData.get("name") ?? ""), tags);
    if (!parsed.ok) return { status: "error", message: parsed.message };
    await createWallTag(parsed.name);
    refreshTags();
    return { status: "success", message: `Etiqueta "${parsed.name}" creada.` };
  }
  const tag = tags.find((t) => t.id === String(formData.get("id") ?? ""));
  if (!tag) return { status: "error", message: "La etiqueta ya no existe." };

  switch (formData.get("intent")) {
    case "rename": {
      const parsed = parseTagName(String(formData.get("name") ?? ""), tags, tag.id);
      if (!parsed.ok) return { status: "error", message: parsed.message };
      await updateWallTag(tag.id, { name: parsed.name });
      refreshTags();
      return { status: "success", message: `"${tag.name}" ahora se llama "${parsed.name}".` };
    }
    case "activate":
    case "deactivate": {
      const active = formData.get("intent") === "activate";
      await updateWallTag(tag.id, { active });
      refreshTags();
      return {
        status: "success",
        message: active
          ? `"${tag.name}" se puede usar de nuevo.`
          : `"${tag.name}" ya no se ofrece al publicar; las publicaciones antiguas la conservan.`,
      };
    }
    case "delete": {
      const used = (await getWallTagUsage())[tag.id] ?? 0;
      await deleteWallTag(tag.id);
      refreshTags();
      return {
        status: "success",
        message: used
          ? `"${tag.name}" se eliminó; ${used === 1 ? "1 publicación quedó" : `${used} publicaciones quedaron`} sin etiqueta.`
          : `"${tag.name}" se eliminó.`,
      };
    }
    default:
      return { status: "error", message: "Acción desconocida." };
  }
}

export async function createUpcomingEventAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  if (!can(session.resident.role, "wall:publish")) return forbidden;
  const field = (name: string) => String(formData.get(name) ?? "");
  const parsed = parseUpcomingEvent(
    {
      title: field("title"),
      date: field("date"),
      time: field("time"),
      location: field("location"),
      linkUrl: field("linkUrl"),
      note: field("note"),
    },
    { now: new Date(), timeZone: site.timeZone },
  );
  if (!parsed.ok) return { status: "error", message: parsed.message };
  await createUpcomingEvent(parsed.input);
  refresh();
  return { status: "success", message: `"${parsed.input.title}" aparecerá en el inicio hasta el día del evento.` };
}

export async function deleteUpcomingEventAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await wallSession();
  if (!session) return off;
  if (!can(session.resident.role, "wall:publish")) return forbidden;
  await deleteUpcomingEvent(String(formData.get("id") ?? ""));
  refresh();
  return { status: "success", message: "Aviso del próximo evento borrado." };
}

/** El vecino oculta el aviso de un evento en su inicio (se recuerda en este dispositivo). */
export async function dismissUpcomingEventAction(formData: FormData): Promise<void> {
  const cookieStore = await cookies();
  const id = String(formData.get("id") ?? "");
  if (!/^[\w-]{1,64}$/.test(id)) return;
  const current = (cookieStore.get(DISMISSED_EVENTS_COOKIE)?.value ?? "").split(",").filter(Boolean);
  // * Solo los últimos: los eventos pasados ya no se muestran y no hace falta recordarlos.
  const next = [...new Set([...current, id])].slice(-20);
  cookieStore.set(DISMISSED_EVENTS_COOKIE, next.join(","), { ...cookieOptions, maxAge: 60 * 60 * 24 * 365 });
  refresh();
}
