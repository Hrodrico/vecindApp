import { downloadPhoto, storePhoto } from "@/lib/photo-files";
import { supabaseFiles } from "../files";
import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import type { MaintenanceRequest } from "@/types/content";
import type { Database } from "@/types/database";
import type { MaintenanceStore } from "@/lib/store/types";
import { communityId, iso, notAllowed } from "./shared";

const MAINTENANCE_BUCKET = "maintenance";

type Supabase = Awaited<ReturnType<typeof createSupabaseClient>>;

// * Un solo literal (no concatenado): así supabase-js deduce el tipo de cada fila.
const MAINTENANCE_COLUMNS =
  "id, title, description, category, priority, scope, unit_id, status, assignee, created_at, started_at, resolved_at, confirmed_at, confirmed_by_reporter, photos_purged_at, maintenance_photos(id, width, height, sort_order, kind)";

const MAINTENANCE_DETAIL_COLUMNS =
  `${MAINTENANCE_COLUMNS}, maintenance_updates(id, status, note, author_name, created_at), maintenance_costs(provider, amount), maintenance_comments(id, body, author_name, created_at)` as const;

type MaintenanceRow = Pick<
  Database["public"]["Tables"]["maintenance_requests"]["Row"],
  | "id"
  | "title"
  | "description"
  | "category"
  | "priority"
  | "scope"
  | "unit_id"
  | "status"
  | "assignee"
  | "created_at"
  | "started_at"
  | "resolved_at"
  | "confirmed_at"
  | "confirmed_by_reporter"
  | "photos_purged_at"
> & {
  maintenance_photos: { id: string; width: number; height: number; sort_order: number; kind: string }[];
};

/** Lo que la base entrega aparte (maintenance_viewer_info): quién la reportó, si mira esa persona o la gestión. */
type MaintenanceViewerInfo = { reporterId?: string; supportCount: number; supportedByMe: boolean };

/**
 * ! RLS no oculta columnas: quién reportó y quién apoya ya no se leen de la tabla (los cruzaría con su nombre en
 * ! el muro). maintenance_viewer_info() los entrega solo a quien corresponde.
 */
async function maintenanceViewerInfo(supabase: Supabase, ids: string[]) {
  const info = new Map<string, MaintenanceViewerInfo>();
  if (!ids.length) return info;
  const { data, error } = await supabase.rpc("maintenance_viewer_info", { p_ids: ids });
  if (error) fail("leer los apoyos de las solicitudes", error);
  for (const row of data)
    info.set(row.request_id, {
      reporterId: row.reporter_id ?? undefined,
      supportCount: row.support_count,
      supportedByMe: row.supported_by_me,
    });
  return info;
}

function toMaintenance(row: MaintenanceRow, info?: MaintenanceViewerInfo): MaintenanceRequest {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    scope: row.scope,
    unitId: row.unit_id ?? undefined,
    reporterId: info?.reporterId,
    status: row.status,
    assignee: row.assignee ?? undefined,
    createdAt: iso(row.created_at),
    startedAt: row.started_at ? iso(row.started_at) : undefined,
    resolvedAt: row.resolved_at ? iso(row.resolved_at) : undefined,
    photosPurgedAt: row.photos_purged_at ? iso(row.photos_purged_at) : undefined,
    confirmedAt: row.confirmed_at ? iso(row.confirmed_at) : undefined,
    confirmedByReporter: row.confirmed_by_reporter ?? undefined,
    photos: row.maintenance_photos
      .toSorted((a, b) => a.sort_order - b.sort_order)
      .map(({ id, width, height, sort_order, kind }) => ({
        id,
        width,
        height,
        sortOrder: sort_order,
        kind: kind === "resolution" ? "resolution" : "report",
      })),
    updates: [],
    comments: [],
    supportCount: info?.supportCount ?? 0,
    supportedByMe: info?.supportedByMe ?? false,
  };
}

/** Quién escribió cada pregunta: el id solo si fue quien mira o si gestiona; si fue quien reportó, siempre. */
async function maintenanceCommentAuthors(supabase: Supabase, requestId: string) {
  const authors = new Map<string, { authorId?: string; byReporter: boolean }>();
  const { data, error } = await supabase.rpc("maintenance_comment_authors", { p_request_id: requestId });
  if (error) fail("leer quién escribió las preguntas", error);
  for (const row of data)
    authors.set(row.comment_id, { authorId: row.author_id ?? undefined, byReporter: row.by_reporter });
  return authors;
}

/** Nombre y correo de quien reportó: la función solo responde a la gestión (al resto, nada). */
async function maintenanceReporter(supabase: Supabase, requestId: string) {
  const { data, error } = await supabase.rpc("maintenance_reporter", { p_id: requestId });
  if (error) fail("leer quién reportó la solicitud", error);
  const [reporter] = data ?? [];
  return reporter ?? null;
}

/** Solicitudes de mantención. */
export const maintenanceStore: MaintenanceStore = {
  async getMaintenanceRequests({ statuses, scope, page, perPage }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("maintenance_requests")
      .select(MAINTENANCE_COLUMNS, { count: "exact" })
      .eq("community_id", communityId)
      .in("status", statuses);
    if (scope) query = query.eq("scope", scope);
    const from = (page - 1) * perPage;
    // * Urgentes primero (en el enum, 'urgent' va después de 'normal') y luego las más recientes.
    const { data, error, count } = await query
      .order("priority", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, from + perPage - 1);
    if (error) fail("leer las solicitudes de mantención", error);
    const info = await maintenanceViewerInfo(
      supabase,
      data.map((row) => row.id),
    );
    return { requests: data.map((row) => toMaintenance(row, info.get(row.id))), total: count ?? 0 };
  },

  /** Quién reportó: nombre (y correo) solo para la gestión; al resto la base no se lo entrega. */
  async getMaintenanceRequest(id, viewer) {
    const supabase = await createSupabaseClient();
    // * Proveedor y costo vienen vacíos para quien no gestiona: RLS de maintenance_costs.
    const { data } = await supabase
      .from("maintenance_requests")
      .select(MAINTENANCE_DETAIL_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (!data) return null;
    // * La relación es por llave compuesta: llega como lista (de 0 o 1).
    const [cost] = data.maintenance_costs;
    const [reporter, info, authors] = await Promise.all([
      viewer.manager ? maintenanceReporter(supabase, id) : null,
      maintenanceViewerInfo(supabase, [id]),
      maintenanceCommentAuthors(supabase, id),
    ]);
    return {
      ...toMaintenance(data, info.get(id)),
      reporterName: reporter?.name ?? undefined,
      updates: data.maintenance_updates
        .toSorted((a, b) => a.created_at.localeCompare(b.created_at))
        .map((u) => ({
          id: u.id,
          status: u.status,
          note: u.note ?? undefined,
          authorName: u.author_name ?? undefined,
          createdAt: iso(u.created_at),
        })),
      comments: data.maintenance_comments
        .toSorted((a, b) => a.created_at.localeCompare(b.created_at))
        .map((c) => ({
          id: c.id,
          body: c.body,
          authorId: authors.get(c.id)?.authorId,
          authorName: c.author_name ?? undefined,
          byReporter: authors.get(c.id)?.byReporter ?? false,
          createdAt: iso(c.created_at),
        })),
      cost: cost ? { provider: cost.provider ?? undefined, amount: cost.amount ?? undefined } : undefined,
    };
  },

  async createMaintenanceRequest(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("maintenance_requests")
      .insert({
        community_id: communityId,
        title: input.title,
        description: input.description,
        category: input.category,
        priority: input.priority,
        scope: input.scope,
        unit_id: input.unitId ?? null,
      })
      .select("id")
      .single();
    if (error) fail("reportar el problema", error);
    return data.id;
  },

  async addMaintenancePhoto(requestId, photo, kind = "report") {
    const supabase = await createSupabaseClient();
    await storePhoto(supabaseFiles(supabase), MAINTENANCE_BUCKET, requestId, photo, ({ path, thumbPath }) =>
      supabase.from("maintenance_photos").insert({
        community_id: communityId,
        request_id: requestId,
        storage_path: path,
        thumb_path: thumbPath,
        width: photo.width,
        height: photo.height,
        sort_order: photo.sortOrder,
        kind,
      }),
    );
  },

  async setMaintenanceSupport(requestId, personId, supported) {
    const supabase = await createSupabaseClient();
    const { error } = supported
      ? await supabase
          .from("maintenance_supports")
          .upsert(
            { community_id: communityId, request_id: requestId, person_id: personId },
            { onConflict: "request_id,person_id", ignoreDuplicates: true },
          )
      : await supabase.from("maintenance_supports").delete().eq("request_id", requestId).eq("person_id", personId);
    return error ? changeError("guardar tu apoyo", error) : { ok: true };
  },

  // * El autor lo pone la base desde la sesión (set_maintenance_author).
  async addMaintenanceComment(requestId, body) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase
      .from("maintenance_comments")
      .insert({ community_id: communityId, request_id: requestId, body });
    return error ? changeError("enviar el mensaje", error) : { ok: true };
  },

  async editOwnMaintenance(requestId, _personId, input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("edit_own_maintenance", {
      p_id: requestId,
      p_title: input.title,
      p_description: input.description,
      p_category: input.category,
      p_priority: input.priority,
    });
    return error ? changeError("editar la solicitud", error) : { ok: true };
  },

  async withdrawOwnMaintenance(requestId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("withdraw_own_maintenance", { p_id: requestId });
    return error ? changeError("retirar la solicitud", error) : { ok: true };
  },

  async confirmMaintenance(requestId, answer) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("confirm_maintenance", {
      p_id: requestId,
      p_ok: answer.ok,
      p_note: answer.note,
    });
    return error ? changeError("confirmar la solicitud", error) : { ok: true };
  },

  async getMaintenanceReporterEmail(requestId) {
    const supabase = await createSupabaseClient();
    return (await maintenanceReporter(supabase, requestId))?.email ?? null;
  },

  async getMaintenancePhoto(photoId, thumb) {
    const supabase = await createSupabaseClient();
    const { data: photo } = await supabase
      .from("maintenance_photos")
      .select("storage_path, thumb_path")
      .eq("id", photoId)
      .maybeSingle();
    return photo ? downloadPhoto(supabaseFiles(supabase), MAINTENANCE_BUCKET, photo, thumb) : null;
  },

  async changeMaintenanceStatus(id, change) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("change_maintenance_status", {
      p_id: id,
      p_status: change.status,
      p_note: change.note,
      p_assignee: change.assignee,
      p_provider: change.provider,
      p_amount: change.amount,
    });
    return error ? changeError("cambiar el estado", error) : { ok: true };
  },

  async updateMaintenanceDetails(id, details) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("maintenance_requests")
      .update({
        category: details.category,
        priority: details.priority,
        scope: details.scope,
        unit_id: details.scope === "unit" ? (details.unitId ?? null) : null,
      })
      .eq("id", id)
      .select("id");
    if (error) return changeError("corregir la solicitud", error);
    return data.length ? { ok: true } : notAllowed;
  },
};
