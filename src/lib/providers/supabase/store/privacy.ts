import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import { defaultRetention } from "@/lib/retention";
import type { PrivacyStore } from "@/lib/store/types";
import { communityId, notAllowed } from "./shared";

/** Plazos de conservación y aviso de privacidad. */
export const privacyStore: PrivacyStore = {
  async getRetentionSettings() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select(
        "reservation_retention_months, visitor_retention_months, frequent_visitor_retention_months, audit_retention_months, inactive_person_retention_months, maintenance_photo_retention_months, notification_retention_months, pet_retention_months, parcel_retention_months, announcement_retention_months, logbook_retention_months, certificate_retention_months",
      )
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer los plazos de conservación", error);
    const fallback = defaultRetention();
    return {
      reservations: data?.reservation_retention_months ?? fallback.reservations,
      visitors: data?.visitor_retention_months ?? fallback.visitors,
      frequentVisitors: data?.frequent_visitor_retention_months ?? fallback.frequentVisitors,
      audit: data?.audit_retention_months ?? fallback.audit,
      inactivePeople: data?.inactive_person_retention_months ?? fallback.inactivePeople,
      maintenancePhotos: data?.maintenance_photo_retention_months ?? fallback.maintenancePhotos,
      notifications: data?.notification_retention_months ?? fallback.notifications,
      pets: data?.pet_retention_months ?? fallback.pets,
      parcels: data?.parcel_retention_months ?? fallback.parcels,
      announcements: data?.announcement_retention_months ?? fallback.announcements,
      logbook: data?.logbook_retention_months ?? fallback.logbook,
      certificates: data?.certificate_retention_months ?? fallback.certificates,
    };
  },

  async setRetentionSettings(settings) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .update({
        reservation_retention_months: settings.reservations,
        visitor_retention_months: settings.visitors,
        frequent_visitor_retention_months: settings.frequentVisitors,
        audit_retention_months: settings.audit,
        inactive_person_retention_months: settings.inactivePeople,
        maintenance_photo_retention_months: settings.maintenancePhotos,
        notification_retention_months: settings.notifications,
        pet_retention_months: settings.pets,
        parcel_retention_months: settings.parcels,
        announcement_retention_months: settings.announcements,
        logbook_retention_months: settings.logbook,
        certificate_retention_months: settings.certificates,
      })
      .eq("community_id", communityId)
      .select("community_id");
    if (error) return changeError("cambiar los plazos de conservación", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getPublicPrivacyNotice() {
    const supabase = await createSupabaseClient();
    // * Con una función: la página es pública y la configuración solo la leen los miembros.
    const { data, error } = await supabase.rpc("public_privacy_notice", { p_community: communityId }).maybeSingle();
    if (error) fail("leer el aviso de privacidad", error);
    const fallback = defaultRetention();
    return {
      controllerName: data?.controller_name ?? null,
      contactEmail: data?.contact_email ?? null,
      retention: {
        reservations: data?.reservation_months ?? fallback.reservations,
        visitors: data?.visitor_months ?? fallback.visitors,
        frequentVisitors: data?.frequent_visitor_months ?? fallback.frequentVisitors,
        audit: data?.audit_months ?? fallback.audit,
        inactivePeople: data?.inactive_person_months ?? fallback.inactivePeople,
        maintenancePhotos: data?.maintenance_photo_months ?? fallback.maintenancePhotos,
        notifications: data?.notification_months ?? fallback.notifications,
        pets: data?.pet_months ?? fallback.pets,
        parcels: data?.parcel_months ?? fallback.parcels,
        announcements: data?.announcement_months ?? fallback.announcements,
        logbook: data?.logbook_months ?? fallback.logbook,
        certificates: data?.certificate_months ?? fallback.certificates,
      },
    };
  },

  async setPrivacyContact(contact) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .update({ privacy_controller_name: contact.controllerName, privacy_contact_email: contact.contactEmail })
      .eq("community_id", communityId)
      .select("community_id");
    if (error) return changeError("cambiar el responsable de los datos", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getPrivacyNoticeRead(personId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("privacy_notice_reads")
      .select("version")
      .eq("person_id", personId)
      .maybeSingle();
    if (error) fail("revisar si leíste el aviso de privacidad", error);
    return data?.version ?? null;
  },

  async readPrivacyNotice(_personId, version) {
    const supabase = await createSupabaseClient();
    // * La base toma a la persona de la sesión: nadie deja constancia por otro.
    const { error } = await supabase.rpc("read_privacy_notice", { p_version: version });
    if (error) return changeError("guardar que leíste el aviso de privacidad", error);
    return { ok: true };
  },

  async readConciergePrivacyNotice(version) {
    const supabase = await createSupabaseClient();
    // * La base toma al conserje del turno de este equipo, no de lo que diga la app.
    const { error } = await supabase.rpc("read_concierge_privacy_notice", { p_version: version });
    if (error) return changeError("guardar que leíste el aviso de privacidad", error);
    return { ok: true };
  },

  async getPrivacyReadSummary(version) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("privacy_notice_summary", { p_version: version }).maybeSingle();
    if (error) fail("contar quiénes leyeron el aviso de privacidad", error);
    return {
      read: data?.read_count ?? 0,
      total: data?.total ?? 0,
      concierges: { read: data?.concierge_read_count ?? 0, total: data?.concierge_total ?? 0 },
    };
  },
};
