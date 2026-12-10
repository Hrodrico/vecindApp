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
      (resident) => `  (${c}, ${quote(resident.name)}, ${quote(resident.email)}, ${quote(resident.role)})`,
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
    const spots = config.parking.spots.map(
      (spot, index) => `  (${c}, ${quote(spot.id)}, ${quote(spot.label)}, ${spot.accessible ?? false}, ${index})`,
    );

    return [
      `-- * ${config.name} (${id})`,
      `insert into public.communities (id, name, time_zone) values (${c}, ${quote(config.name)}, ${quote(config.timeZone)});`,
      `insert into public.community_settings (community_id) values (${c});`,
      "",
      "insert into public.units (community_id, code, label, exterior) values",
      `${units.join(",\n")};`,
      "",
      "insert into public.people (community_id, full_name, email, role) values",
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
      "insert into public.parking_spots (community_id, id, label, accessible, sort_order) values",
      `${spots.join(",\n")};`,
      "",
      buildDirectorySql(id, demo.directory),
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
