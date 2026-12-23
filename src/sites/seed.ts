import { PRIVACY_NOTICE_VERSION } from "@/lib/privacy";
import type { Site } from "@/sites";
import { buildDirectorySql } from "./directory-sql";
import { quote } from "./sql";

/**
 * Genera `supabase/seed.sql` desde la config y los datos demo de cada condominio: así la base local
 * y la del CI tienen las mismas viviendas, personas, estacionamientos y directorio que el modo demo.
 *
 * ! Solo datos ficticios (correos `.invalid`): el seed nunca se aplica al proyecto remoto.
 * * Regenerar con `npm run db:seed`; `seed.test.ts` falla si queda desactualizado.
 */
export function buildSeedSql(sites: Record<string, Site>): string {
  const blocks = Object.entries(sites).map(([id, { config, demo }]) => {
    const c = quote(id);
    const units = demo.units.map(
      (unit) => `  (${c}, ${quote(unit.id)}, ${quote(unit.label)}, ${unit.exterior ? "true" : "false"})`,
    );
    const people = demo.residents.map(
      (resident) =>
        `  (${c}, ${quote(resident.name)}, ${quote(resident.email)}, ${quote(resident.role)}, ${resident.committeeResponsible ?? false}, ${resident.committeePosition ? quote(resident.committeePosition) : "null"})`,
    );
    const members = demo.residents
      .filter((resident) => resident.unitId)
      .map(
        (resident) =>
          `  (${quote(resident.unitId ?? "")}, ${quote(resident.email)}, ${quote(resident.relation ?? "owner")})`,
      );
    const vehicles = (demo.vehicles ?? []).map((vehicle) => `  (${quote(vehicle.unitId)}, ${quote(vehicle.plate)})`);
    const maintenance = (demo.maintenance ?? []).map(
      (m) =>
        `  (${quote(m.title)}, ${quote(m.description)}, ${quote(m.category)}, ${quote(m.priority)}, ${quote(m.scope)}, ` +
        `${m.unitId ? quote(m.unitId) : "null"}, ${quote(m.reporterEmail)}, ${quote(m.status)}, ${m.assignee ? quote(m.assignee) : "null"})`,
    );
    const sqlOrNull = (value: string | boolean | undefined) =>
      value === undefined ? "null" : typeof value === "boolean" ? String(value) : quote(value);
    // * La perdida la reporta el primer vecino de la casa: su nombre corto y su celular son el contacto.
    const pets = (demo.pets ?? []).map((pet) => {
      const owner = demo.residents.find((resident) => resident.unitId === pet.unitId);
      const lost = pet.lostNote !== undefined;
      return (
        `  (${quote(pet.unitId)}, ${quote(pet.name)}, ${quote(pet.species)}, ${sqlOrNull(pet.speciesOther)}, ` +
        `${sqlOrNull(pet.sex)}, ${sqlOrNull(pet.size)}, ${sqlOrNull(pet.color)}, ${sqlOrNull(pet.breed)}, ` +
        `${pet.birthMonth ? `${quote(`${pet.birthMonth}-01`)}::date` : "null::date"}, ${sqlOrNull(pet.nationalRegistry)}, ` +
        `${sqlOrNull(pet.chip)}, ${lost ? "now()" : "null::timestamptz"}, ${sqlOrNull(pet.lostNote)}, ` +
        `${lost && owner ? quote(owner.name) : "null"})`
      );
    });
    // * Con el nombre de la persona de la casa, como lo copia register_parcel().
    const parcels = (demo.parcels ?? []).map((parcel) => {
      const recipient = demo.residents.find((resident) => resident.email === parcel.recipientEmail);
      const pickup = recipient ?? demo.residents.find((resident) => resident.unitId === parcel.unitId);
      return (
        `  (${quote(parcel.unitId)}, ${sqlOrNull(parcel.recipientEmail)}, ` +
        `${quote(recipient?.name ?? parcel.recipientName ?? "")}, ${parcel.packages}, ${quote(parcel.courier)}, ` +
        `${sqlOrNull(parcel.courierOther)}, ${sqlOrNull(parcel.description)}, ${parcel.fragile}, ` +
        `${parcel.refrigerated}, ${parcel.letter}, ${parcel.daysAgo}, ${parcel.delivered ? quote(pickup?.email ?? "") : "null"})`
      );
    });
    const expected = (demo.expectedParcels ?? []).map(
      (item) =>
        `  (${quote(item.unitId)}, ${quote(item.personEmail)}, ${quote(item.courier)}, ${String(item.daysAhead)}, ` +
        `${item.letter}, ${quote(item.instruction)}, ${sqlOrNull(item.note)})`,
    );
    const announcements = (demo.announcements ?? []).map(
      (item) =>
        `  (${quote(item.kind)}, ${quote(item.title)}, ${quote(item.body)}, ${quote(item.authorRole)}, ${item.daysAgo}, ` +
        `${item.eventInDays ?? "null::integer"}, ${item.fromTime ? `${quote(item.fromTime)}::time` : "null::time"}, ` +
        `${item.toTime ? `${quote(item.toTime)}::time` : "null::time"}, ${item.visibleDays}, ${item.unitIds === undefined})`,
    );
    const templates = (demo.announcementTemplates ?? []).map(
      (item) =>
        `  (${c}, ${quote(item.kind)}, ${quote(item.title)}, ${quote(item.body)}, ${item.visibleDays}, ${item.push})`,
    );
    const logbook = (demo.logbook ?? []).map(
      (item) =>
        `  (${quote(item.kind)}, ${quote(item.activity)}, ${quote(item.notes ?? "")}, ${sqlOrNull(item.unitId)}, ` +
        `${item.hoursAgo}, ${sqlOrNull(item.response)}, ${item.closed ?? false})`,
    );
    const phrases = (demo.logbookPhrases ?? []).map(
      ({ text, notes = "" }) => `  (${c}, ${quote(text)}, ${quote(notes)})`,
    );
    const announcementUnits = (demo.announcements ?? []).flatMap((item) =>
      (item.unitIds ?? []).map((unitId) => `  (${quote(item.title)}, ${quote(unitId)})`),
    );
    const spots = config.parking.spots.map(
      (spot, index) => `  (${c}, ${quote(spot.id)}, ${quote(spot.label)}, ${spot.accessible ?? false}, ${index})`,
    );

    return [
      `-- * ${config.name} (${id})`,
      `insert into public.communities (id, name, time_zone) values (${c}, ${quote(config.name)}, ${quote(config.timeZone)});`,
      // * Las reglas de reserva viven en la base: el seed las toma del demo.
      "insert into public.community_settings (community_id, parking_max_hours, parking_max_active_per_unit,",
      `  parking_booking_window_days, parking_slot_minutes) values (${c}, ${demo.parkingRules.maxHours}, ${demo.parkingRules.maxActivePerUnit}, ${demo.parkingRules.bookingWindowDays}, ${demo.parkingRules.slotMinutes});`,
      "",
      "insert into public.units (community_id, code, label, exterior) values",
      `${units.join(",\n")};`,
      "",
      "insert into public.people (community_id, full_name, email, role, committee_responsible, committee_position) values",
      `${people.join(",\n")};`,
      "",
      "insert into public.unit_members (community_id, unit_id, person_id, relation)",
      `select ${c}, u.id, p.id, m.relation::public.unit_relation`,
      "from (values",
      `${members.join(",\n")}`,
      ") as m (unit_code, email, relation)",
      `join public.units u on u.community_id = ${c} and u.code = m.unit_code`,
      `join public.people p on p.community_id = ${c} and p.email = m.email;`,
      "",
      "-- * Las personas del demo ya leyeron el aviso de privacidad: entran directo (los E2E contra Supabase también).",
      "insert into public.privacy_notice_reads (person_id, community_id, version)",
      `select id, community_id, ${quote(PRIVACY_NOTICE_VERSION)} from public.people where community_id = ${c};`,
      "",
      ...(vehicles.length
        ? [
            "insert into public.vehicles (community_id, unit_id, plate)",
            `select ${c}, u.id, v.plate`,
            "from (values",
            `${vehicles.join(",\n")}`,
            ") as v (unit_code, plate)",
            `join public.units u on u.community_id = ${c} and u.code = v.unit_code;`,
            "",
          ]
        : []),
      ...(maintenance.length
        ? [
            "insert into public.maintenance_requests (community_id, title, description, category, priority, scope, unit_id, reporter_id, status, assignee)",
            `select ${c}, m.title, m.description, m.category, m.priority::public.maintenance_priority, m.scope::public.maintenance_scope, u.id, p.id, m.status::public.maintenance_status, m.assignee`,
            "from (values",
            `${maintenance.join(",\n")}`,
            ") as m (title, description, category, priority, scope, unit_code, email, status, assignee)",
            `left join public.units u on u.community_id = ${c} and u.code = m.unit_code`,
            `join public.people p on p.community_id = ${c} and p.email = m.email;`,
            "",
          ]
        : []),
      ...(pets.length
        ? [
            "insert into public.pets (community_id, unit_id, name, species, species_other, sex, size, color, breed, birth_month, national_registry, chip, lost_at, lost_note, lost_contact_name)",
            `select ${c}, u.id, m.name, m.species, m.species_other, m.sex, m.size, m.color, m.breed, m.birth_month, m.national_registry, m.chip, m.lost_at, m.lost_note, m.lost_contact_name`,
            "from (values",
            `${pets.join(",\n")}`,
            ") as m (unit_code, name, species, species_other, sex, size, color, breed, birth_month, national_registry, chip, lost_at, lost_note, lost_contact_name)",
            `join public.units u on u.community_id = ${c} and u.code = m.unit_code;`,
            "",
          ]
        : []),
      ...(parcels.length
        ? [
            "insert into public.parcels (community_id, unit_id, recipient_id, recipient_name, for_holders, packages, courier, courier_other, description, fragile, refrigerated, letter, important, received_at, status, delivered_at, delivered_to_id, delivered_to_name)",
            `select ${c}, u.id, p.id, m.recipient_name, p.id is null, m.packages, m.courier, m.courier_other, m.description, m.fragile, m.refrigerated, m.letter, m.letter, now() - make_interval(days => m.days_ago, hours => 1), case when d.id is null then 'pending' else 'delivered' end, case when d.id is not null then now() - make_interval(days => greatest(m.days_ago - 1, 0)) end, d.id, d.full_name`,
            "from (values",
            `${parcels.join(",\n")}`,
            ") as m (unit_code, email, recipient_name, packages, courier, courier_other, description, fragile, refrigerated, letter, days_ago, delivered_email)",
            `join public.units u on u.community_id = ${c} and u.code = m.unit_code`,
            `left join public.people p on p.community_id = ${c} and p.email = m.email`,
            `left join public.people d on d.community_id = ${c} and d.email = m.delivered_email;`,
            "",
          ]
        : []),
      ...(expected.length
        ? [
            "insert into public.expected_parcels (community_id, unit_id, person_id, courier, expected_on, letter, instruction, note)",
            `select ${c}, u.id, p.id, m.courier, current_date + m.days_ahead, m.letter, m.instruction, m.note`,
            "from (values",
            `${expected.join(",\n")}`,
            ") as m (unit_code, email, courier, days_ahead, letter, instruction, note)",
            `join public.units u on u.community_id = ${c} and u.code = m.unit_code`,
            `join public.people p on p.community_id = ${c} and p.email = m.email;`,
            "",
          ]
        : []),
      ...(announcements.length
        ? [
            "insert into public.announcements (community_id, kind, title, body, event_on, from_time, to_time, visible_until, all_units, published_at, author_id, author_role)",
            `select ${c}, m.kind, m.title, m.body, t.today + m.event_in_days, m.from_time, m.to_time, t.today + m.visible_days, m.all_units, now() - make_interval(days => m.days_ago, mins => 30), a.id, a.role`,
            "from (values",
            `${announcements.join(",\n")}`,
            ") as m (kind, title, body, author_role, days_ago, event_in_days, from_time, to_time, visible_days, all_units)",
            `cross join (select (now() at time zone ${quote(config.timeZone)})::date as today) t`,
            `cross join lateral (select id, role from public.people where community_id = ${c} and role::text = m.author_role order by email limit 1) a;`,
            "",
          ]
        : []),
      ...(announcementUnits.length
        ? [
            "insert into public.announcement_units (announcement_id, unit_id)",
            "select a.id, u.id",
            "from (values",
            `${announcementUnits.join(",\n")}`,
            ") as m (title, unit_code)",
            `join public.announcements a on a.community_id = ${c} and a.title = m.title`,
            `join public.units u on u.community_id = ${c} and u.code = m.unit_code;`,
            "",
          ]
        : []),
      ...(templates.length
        ? [
            "insert into public.announcement_templates (community_id, kind, title, body, visible_days, push) values",
            `${templates.join(",\n")};`,
            "",
          ]
        : []),
      ...(logbook.length
        ? [
            "-- * Libro de novedades: lo anota la cuenta de conserjería; lo respondido, la administración.",
            "insert into public.logbook_entries (community_id, kind, occurred_at, activity, notes, unit_id, status, response, responded_at, responder_id, responder_role, author_id, author_role)",
            `select ${c}, m.kind, now() - make_interval(hours => m.hours_ago), m.activity, m.notes, u.id,`,
            "  case when m.kind = 'complaint' then case when m.closed then 'closed' else 'open' end end,",
            "  m.response, case when m.response is not null then now() - make_interval(hours => m.hours_ago) end,",
            "  case when m.response is not null then r.id end, case when m.response is not null then r.role end, a.id, a.role",
            "from (values",
            `${logbook.join(",\n")}`,
            ") as m (kind, activity, notes, unit_code, hours_ago, response, closed)",
            `left join public.units u on u.community_id = ${c} and u.code = m.unit_code`,
            `cross join lateral (select id, role from public.people where community_id = ${c} and role = 'concierge' order by email limit 1) a`,
            `cross join lateral (select id, role from public.people where community_id = ${c} and role = 'admin' order by email limit 1) r;`,
            "",
          ]
        : []),
      ...(phrases.length
        ? ["insert into public.logbook_phrases (community_id, text, notes) values", `${phrases.join(",\n")};`, ""]
        : []),
      "insert into public.parking_spots (community_id, id, label, accessible, sort_order) values",
      `${spots.join(",\n")};`,
      "",
      buildDirectorySql(id, demo.directory),
      "",
      "-- * Indicadores con los datos de arriba (en el remoto los calcula pg_cron cada hora).",
      `select public.refresh_indicators(${c}, true);`,
    ].join("\n");
  });

  return [
    "-- ! Archivo generado por src/sites/seed.ts (npm run db:seed): no editar a mano.",
    "-- ! Datos ficticios del modo demo para la base local y el CI. Nunca aplicarlo al proyecto remoto.",
    "",
    blocks.join("\n\n"),
    "",
  ].join("\n");
}
