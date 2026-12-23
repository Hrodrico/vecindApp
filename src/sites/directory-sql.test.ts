import { describe, expect, it } from "vitest";
import { buildDirectorySql } from "./directory-sql";

describe("buildDirectorySql", () => {
  it("reemplaza el directorio del condominio y escapa las comillas", () => {
    const sql = buildDirectorySql("test-condo", {
      groups: [
        { id: "administration", title: "Administración", contacts: [{ name: "María O'Brien", role: "Gerenta" }] },
      ],
      links: [],
      notes: [{ id: "a", title: "Certificado", text: "Pídelo a la administración" }],
    });
    expect(sql).toContain("delete from public.directory_groups where community_id = 'test-condo';");
    expect(sql).toContain("'María O''Brien', 'Gerenta', null, null, null, 0");
    expect(sql).toContain("insert into public.directory_notes");
  });

  it("crea el grupo del comité sin sus integrantes, que salen de Vecinos", () => {
    const sql = buildDirectorySql("test-condo", {
      groups: [{ id: "committee", title: "Comité", contacts: [{ name: "Ana Pérez", role: "Presidenta" }] }],
      links: [],
      notes: [],
    });
    expect(sql).toContain("'committee', 'Comité'");
    expect(sql).not.toContain("Ana Pérez");
    expect(sql).not.toContain("insert into public.directory_contacts");
  });

  it("omite lo que el directorio no tiene", () => {
    const sql = buildDirectorySql("test-condo", { groups: [], links: [], notes: [] });
    expect(sql).not.toContain("insert into");
    expect(sql).not.toContain("do $directory$");
  });
});
