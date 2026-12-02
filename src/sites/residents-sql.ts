import type { ResidentRole, ResidentsImport } from "@/types/content";
import type { ParkingSpot } from "@/types/site";
import { normalizePlate } from "../lib/plate.ts";
import { normalizeRut } from "../lib/rut.ts";
import { communityGuardSql, optional, quote } from "./sql.ts";

/**
 * SQL de la carga inicial de un condominio: viviendas, estacionamientos (de su config), personas
 * con sus viviendas y patentes. Lo usa `npm run db:residents` con `private/<id>/residents.json`.
 *
 * * Normaliza con las mismas reglas de la app (RUT, patentes) y descarta lo inválido con un aviso.
 * * Los avisos nombran a la persona por su número y su vivienda, nunca por sus datos: se ven en la terminal.
 * ! Solo para la carga inicial: se detiene si el condominio ya tiene personas (no sincroniza cambios).
 */

export type ResidentsSql = {
  sql: string;
  warnings: string[];
  stats: { units: number; spots: number; people: number; withEmail: number; memberships: number; vehicles: number };
};

const EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/;

/** Correo en minúsculas y sin espacios (en la planilla a veces se cuela uno), o null si no es válido. */
export function normalizeEmail(value: string): string | null {
  const email = value.replace(/\s+/g, "").toLowerCase();
  return EMAIL.test(email) ? email : null;
}

/**
 * Celular chileno como se muestra en la app ("+56 9 1234 5678"), desde "56912345678",
 * "912345678" o "+56 9 1234 5678". null si no tiene 9 dígitos después del 56.
 */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(/\D/g, "").replace(/^56(?=\d{9}$)/, "");
  if (!/^\d{9}$/.test(digits)) return null;
  return `+56 ${digits[0]} ${digits.slice(1, 5)} ${digits.slice(5)}`;
}

export function buildResidentsSql(communityId: string, data: ResidentsImport, spots: ParkingSpot[]): ResidentsSql {
  const c = quote(communityId);
  const warnings: string[] = [];
  const unitCodes = new Set(data.units.map((unit) => unit.code));
  const emails = new Set<string>();
  const ruts = new Set<string>();
  const plates = new Set<string>();
  const stats = { units: data.units.length, spots: spots.length, people: 0, withEmail: 0, memberships: 0, vehicles: 0 };

  for (const unit of data.units) {
    if (!/^[a-z0-9-]+$/.test(unit.code)) throw new Error(`Código de vivienda inválido: "${unit.code}" (solo a-z, 0-9 y guiones).`);
  }

  const people = data.people.map((person, index) => {
    const where = person.units.length ? person.units.map((u) => data.units.find((x) => x.code === u.code)?.label ?? u.code).join(", ") : "sin vivienda";
    const who = `persona #${index + 1} (${where})`;
    if (!person.name.trim()) throw new Error(`${who}: falta el nombre.`);

    const email = person.email ? normalizeEmail(person.email) : null;
    if (person.email && !email) warnings.push(`${who}: correo inválido, queda sin correo (no podrá ingresar).`);
    else if (email && person.email && email !== person.email.trim().toLowerCase()) warnings.push(`${who}: se corrigió el formato del correo, revísalo.`);
    if (email && emails.has(email)) throw new Error(`${who}: correo repetido. Une a la persona en una sola entrada con todas sus viviendas.`);
    if (!email) warnings.push(`${who}: sin correo, no podrá ingresar hasta que se agregue.`);
    if (email) emails.add(email);

    let rut = person.rut ? normalizeRut(person.rut) : null;
    if (person.rut && !rut) warnings.push(`${who}: RUT inválido, queda sin RUT.`);
    if (rut && ruts.has(rut)) {
      warnings.push(`${who}: RUT repetido con otra persona, queda sin RUT.`);
      rut = null;
    }
    if (rut) ruts.add(rut);

    const phone = person.phone ? normalizePhone(person.phone) : null;
    if (person.phone && !phone) warnings.push(`${who}: teléfono con formato desconocido, queda sin teléfono.`);

    const memberships = person.units.filter((membership, i, all) => {
      if (!unitCodes.has(membership.code)) throw new Error(`${who}: la vivienda "${membership.code}" no está en units.`);
      return all.findIndex((other) => other.code === membership.code) === i;
    });

    const vehicles = (person.plates ?? []).flatMap(({ unitCode, plate }) => {
      // * Solo patentes chilenas: en una planilla, el formato libre de las extranjeras aceptaría texto como "MOTO".
      const normalized = normalizePlate(plate);
      if (!normalized) {
        warnings.push(`${who}: patente que no tiene formato chileno, se omite.`);
        return [];
      }
      if (plates.has(normalized)) return [];
      plates.add(normalized);
      return [{ unitCode, plate: normalized }];
    });

    stats.people++;
    if (email) stats.withEmail++;
    stats.memberships += memberships.length;
    stats.vehicles += vehicles.length;
    return { name: person.name.trim(), email, rut, phone, role: person.role ?? ("resident" satisfies ResidentRole), memberships, vehicles };
  });

  const unitId = (code: string) => `(select id from public.units where community_id = ${c} and code = ${quote(code)})`;
  const personBlocks = people.map((person) =>
    [
      "  insert into public.people (community_id, full_name, email, rut, phone, role)",
      `    values (${c}, ${quote(person.name)}, ${optional(person.email)}, ${optional(person.rut)}, ${optional(person.phone)}, ${quote(person.role)})`,
      "    returning id into p;",
      ...person.memberships.map(
        (m) => `  insert into public.unit_members (community_id, unit_id, person_id, relation) values (${c}, ${unitId(m.code)}, p, ${quote(m.relation)});`,
      ),
      ...person.vehicles.map(
        (v) => `  insert into public.vehicles (community_id, unit_id, plate) values (${c}, ${unitId(v.unitCode)}, ${quote(v.plate)});`,
      ),
    ].join("\n"),
  );

  const sql = [
    `-- * Carga inicial de ${communityId}: ${stats.units} viviendas, ${stats.spots} estacionamientos y ${stats.people} personas.`,
    communityGuardSql(communityId),
    "do $guard$",
    "begin",
    `  if exists (select 1 from public.people where community_id = ${c}) then`,
    `    raise exception 'El condominio ${communityId} ya tiene personas: esta carga es solo la inicial.';`,
    "  end if;",
    "end;",
    "$guard$;",
    "",
    "insert into public.units (community_id, code, label) values",
    `${data.units.map((unit) => `  (${c}, ${quote(unit.code)}, ${quote(unit.label)})`).join(",\n")}`,
    "on conflict (community_id, code) do nothing;",
    "",
    ...(spots.length
      ? [
          "insert into public.parking_spots (community_id, id, label, accessible, sort_order) values",
          `${spots.map((spot, i) => `  (${c}, ${quote(spot.id)}, ${quote(spot.label)}, ${spot.accessible ?? false}, ${i})`).join(",\n")}`,
          "on conflict do nothing;",
          "",
        ]
      : []),
    "do $people$",
    "declare",
    "  p uuid;",
    "begin",
    personBlocks.join("\n"),
    "end;",
    "$people$;",
  ].join("\n");

  return { sql, warnings, stats };
}
