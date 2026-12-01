import { describe, expect, it } from "vitest";
import { sites } from "@/sites";
import { buildSeedSql } from "./seed";

describe("seed de la base local", () => {
  // * Si falla, los datos demo cambiaron: regenera el seed con `npm run db:seed`.
  it("supabase/seed.sql está al día con los datos demo de cada condominio", async () => {
    await expect(buildSeedSql(sites)).toMatchFileSnapshot("../../supabase/seed.sql");
  });

  it("escapa las comillas simples de los textos", () => {
    const [site] = Object.values(sites);
    const sql = buildSeedSql({
      "test-condo": { ...site, config: { ...site.config, name: "Condominio O'Higgins" } },
    });
    expect(sql).toContain("'Condominio O''Higgins'");
  });
});
