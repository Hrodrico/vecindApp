import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * * Los scripts de limpieza (supabase/scripts) se ejecutan a mano en el SQL Editor. Si una migración nueva
 * * crea una tabla, este test exige agregarla a limpiar-todo.sql y, si guarda movimientos (lo que se genera
 * * al usar la app), también a limpiar-movimientos.sql.
 */
const root = join(__dirname, "../..");
const migrationsDir = join(root, "supabase/migrations");

function tablesIn(sql: string, pattern: RegExp): Set<string> {
  return new Set([...sql.matchAll(pattern)].map((match) => match[1]));
}

const migrations = readdirSync(migrationsDir)
  .filter((file) => file.endsWith(".sql"))
  .map((file) => readFileSync(join(migrationsDir, file), "utf8"))
  .join("\n");
const created = tablesIn(migrations, /create table (?:if not exists )?public\.(\w+)/gi);
for (const dropped of tablesIn(migrations, /drop table (?:if exists )?public\.(\w+)/gi)) created.delete(dropped);

const truncated = (file: string) => {
  const sql = readFileSync(join(root, "supabase/scripts", file), "utf8");
  return tablesIn(/truncate table([^;]*);/i.exec(sql)?.[1] ?? "", /public\.(\w+)/g);
};

describe("scripts de limpieza de la base", () => {
  it("limpiar-todo.sql vacía todas las tablas de las migraciones", () => {
    expect([...truncated("limpiar-todo.sql")].sort()).toEqual([...created].sort());
  });

  it("limpiar-movimientos.sql solo vacía tablas que existen y que también vacía limpiar-todo.sql", () => {
    const all = truncated("limpiar-todo.sql");
    const movements = [...truncated("limpiar-movimientos.sql")];
    expect(movements.length).toBeGreaterThan(0);
    expect(movements.filter((table) => !all.has(table))).toEqual([]);
  });

  it("limpiar-movimientos.sql conserva las tablas base de la comunidad", () => {
    const movements = truncated("limpiar-movimientos.sql");
    const base = ["communities", "community_settings", "units", "people", "unit_members", "vehicles", "parking_spots"];
    expect(base.filter((table) => movements.has(table))).toEqual([]);
  });
});
