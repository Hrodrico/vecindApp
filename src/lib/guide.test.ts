import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  GUIDE_FULL_PATH,
  GUIDE_FAQS_VISIBLE,
  GUIDE_PATH,
  GUIDE_PDF_IMAGE_DIR,
  guideAudiences,
  guideFaqs,
  guideFaqsFor,
  guideImageSrc,
  guideSectionHref,
  guideSections,
  guideSectionsFor,
  parseGuideAudience,
  guideText,
  type GuideNames,
  type GuideToggles,
  stepLetter,
} from "@/lib/guide";
import { site } from "@/lib/site";
import type { ModuleKey } from "@/types/site";

const allModules: ModuleKey[] = [
  "parking",
  "wall",
  "visitors",
  "community",
  "maintenance",
  "pets",
  "parcels",
  "announcements",
  "logbook",
  "indicators",
];
const everything: GuideToggles = {
  modules: Object.fromEntries(allModules.map((key) => [key, true])),
  features: {
    visitorsFrequent: true,
    visitorsPass: true,
    conciergeShift: true,
    visitorsIdScan: true,
    residenceCertificate: true,
  },
};
const nothing: GuideToggles = { modules: {}, features: {} };
const labels = Object.fromEntries(allModules.map((key) => [key, `Módulo ${key}`])) as Record<ModuleKey, string>;
const names: GuideNames = { term: "concierge", labels };
const guardNames: GuideNames = { term: "guard", labels };

describe("guideSectionsFor", () => {
  it("separa lo básico de lo completo para los vecinos", () => {
    const basic = guideSectionsFor("residents", "basic", everything, names);
    const full = guideSectionsFor("residents", "full", everything, names);
    expect(basic.map(({ id }) => id)).toContain("reservar");
    expect(full.map(({ id }) => id)).not.toContain("reservar");
    expect(full.map(({ id }) => id)).toContain("mascotas");
    expect(basic.every(({ audience }) => audience === "residents")).toBe(true);
  });

  it("sin nivel, los vecinos reciben la guía entera", () => {
    const ids = guideSectionsFor("residents", undefined, everything, names).map(({ id }) => id);
    expect(ids).toContain("reservar");
    expect(ids).toContain("mascotas");
  });

  it("oculta la opción de una sección apagada", () => {
    const optionNames = (features: GuideToggles["features"]) =>
      guideSectionsFor("admin", undefined, { ...everything, features }, names)
        .find(({ id }) => id === "admin-estacionamientos")
        ?.options?.map(({ name }) => name);
    expect(optionNames({ parkingWorkPermit: true })).toContain("Dar un permiso por obra");
    expect(optionNames({})).not.toContain("Dar un permiso por obra");
  });

  it("explica cómo mostrar al conserje de turno aunque esté apagado: la administración lo lee para encenderlo", () => {
    const options = guideSectionsFor("admin", undefined, everything, names).find(
      ({ id }) => id === "admin-conserjes",
    )?.options;
    expect(options?.map(({ name }) => name)).toContain("Mostrar a los vecinos quién está de turno");
    const booth = guideFaqsFor("booth", everything, names).map(({ id }) => id);
    expect(booth).toContain("caseta-que-ven");
    // * Los vecinos, solo cuando de verdad lo pueden ver.
    expect(guideFaqsFor("residents", everything, names).map(({ id }) => id)).not.toContain("quien-esta-en-la-caseta");
  });

  it("la caseta tiene una sola guía, sin importar el nivel", () => {
    const basic = guideSectionsFor("booth", "basic", everything, names);
    expect(guideSectionsFor("booth", "full", everything, names)).toEqual(basic);
    expect(basic.map(({ id }) => id)).toContain("caseta-visitas");
  });

  it("oculta lo que necesita un módulo o una sección apagados", () => {
    const ids = guideSectionsFor("residents", "basic", nothing, names).map(({ id }) => id);
    expect(ids).toContain("ingresar");
    expect(ids).not.toContain("reservar");
    const withoutPass = guideSectionsFor("residents", "full", { modules: { visitors: true }, features: {} }, names).map(
      ({ id }) => id,
    );
    expect(withoutPass).toContain("visitas");
    expect(withoutPass).not.toContain("acceso-previo");
  });

  it("usa el nombre del personal del condominio", () => {
    const guard = guideSectionsFor("booth", "basic", everything, guardNames);
    const text = JSON.stringify(guard);
    expect(text).not.toMatch(/conserj/i);
    expect(text).toMatch(/guardia/i);
  });
});

describe("guideFaqsFor", () => {
  it("filtra por público y por lo encendido", () => {
    const residents = guideFaqsFor("residents", nothing, names).map(({ id }) => id);
    expect(residents).toContain("codigo-no-llega");
    expect(residents).not.toContain("cancelar-reserva");
    expect(residents).not.toContain("caseta-sin-cedula");
    expect(guideFaqsFor("booth", everything, names).map(({ id }) => id)).toContain("caseta-sin-cedula");
  });

  it("arma el texto para buscar sin tildes ni mayúsculas", () => {
    const faq = guideFaqsFor("residents", everything, names).find(({ id }) => id === "codigo-no-llega");
    expect(faq?.searchText).toContain("codigo");
    expect(faq?.searchText).toContain("ingreso");
  });

  it("un enlace a la guía apunta a la sección en su página", () => {
    const faq = guideFaqsFor("residents", everything, names).find(({ id }) => id === "instalar");
    expect(faq?.href).toBe(`${GUIDE_PATH}#instalar`);
  });

  it("cada enlace a la guía apunta a una sección que existe", () => {
    const ids = new Set(guideSections.map(({ id }) => id));
    for (const faq of guideFaqs.filter(({ href }) => href?.startsWith("#"))) {
      expect(ids.has(faq.href!.slice(1)), faq.id).toBe(true);
    }
  });

  it("las preguntas de la caseta hablan de la guardia si el condominio lo elige", () => {
    const text = JSON.stringify(
      guideFaqsFor("booth", everything, guardNames).map(({ question, answer }) => [question, answer]),
    );
    expect(text).not.toMatch(/conserj/i);
  });
});

describe("nombres del condominio", () => {
  it("completa el nombre de cada módulo desde la config", () => {
    expect(guideText("Abre {parking} y luego {nada}", names)).toBe("Abre Módulo parking y luego {nada}");
    const reservar = guideSectionsFor("residents", "basic", everything, names).find(({ id }) => id === "reservar");
    expect(reservar?.steps[0].text).toContain("Módulo parking");
    expect(reservar?.linkText).toBe("Ir a Módulo parking");
  });

  it("no deja marcas sin completar", () => {
    const text = JSON.stringify([
      ...(["residents", "booth", "admin"] as const).flatMap((audience) =>
        (["basic", "full"] as const).map((level) => guideSectionsFor(audience, level, everything, names)),
      ),
      guideFaqsFor("residents", everything, names),
      guideFaqsFor("booth", everything, names),
      guideFaqsFor("admin", everything, names),
    ]);
    expect(text).not.toMatch(/\{\w+\}/);
  });
});

describe("preguntas visibles de entrada", () => {
  it("muestra las 5 más consultadas", () => {
    const featured = guideFaqsFor("residents", everything, names).filter((faq) => faq.featured);
    expect(featured.map(({ id }) => id).sort()).toEqual(
      ["cancelar-reserva", "codigo-no-llega", "encomienda-otro", "patente", "visita-frecuente"].sort(),
    );
  });

  it("si una está apagada, completa con otras hasta 5", () => {
    const featured = guideFaqsFor("residents", nothing, names).filter((faq) => faq.featured);
    expect(featured).toHaveLength(GUIDE_FAQS_VISIBLE);
    expect(featured.map(({ id }) => id)).toContain("codigo-no-llega");
    expect(featured.map(({ id }) => id)).not.toContain("cancelar-reserva");
  });
});

describe("guías por perfil", () => {
  it("la caseta y los vecinos ven solo la suya; el comité, ambas, y la administración, además la propia", () => {
    expect(guideAudiences("concierge")).toEqual(["booth"]);
    expect(guideAudiences("resident")).toEqual(["residents"]);
    expect(guideAudiences("events")).toEqual(["residents"]);
    expect(guideAudiences("committee")).toEqual(["residents", "booth"]);
    expect(guideAudiences("admin")).toEqual(["admin", "booth", "residents"]);
    expect(guideAudiences("superadmin")).toEqual(["admin", "booth", "residents"]);
  });

  it("solo abre la guía pedida si el perfil la ve", () => {
    expect(parseGuideAudience("conserjeria", "resident")).toBe("residents");
    expect(parseGuideAudience("conserjeria", "committee")).toBe("booth");
    expect(parseGuideAudience(undefined, "admin")).toBe("admin");
    expect(parseGuideAudience("administracion", "committee")).toBe("residents");
    expect(parseGuideAudience("administracion", "resident")).toBe("residents");
    expect(parseGuideAudience("vecinos", "admin")).toBe("residents");
  });
});

describe("contenido", () => {
  it("ids únicos en las secciones y en las preguntas", () => {
    const sections = guideSections.map(({ id }) => id);
    const faqs = guideFaqs.map(({ id }) => id);
    expect(new Set(sections).size).toBe(sections.length);
    expect(new Set(faqs).size).toBe(faqs.length);
  });

  it("cada captura declarada está para la página y para el PDF (npm run guide:screenshots)", () => {
    for (const section of guideSections.filter(({ image }) => image)) {
      expect(existsSync(join(process.cwd(), "public", guideImageSrc(section.id))), section.id).toBe(true);
      expect(existsSync(join(process.cwd(), GUIDE_PDF_IMAGE_DIR, `${section.id}.jpg`)), `${section.id} (PDF)`).toBe(
        true,
      );
    }
  });

  it("la guía de la administración no menciona lo que solo ve el super administrador", () => {
    const admin = JSON.stringify([
      guideSectionsFor("admin", undefined, everything, names),
      guideFaqsFor("admin", everything, names),
    ]);
    expect(admin).not.toMatch(/bloque|super administrador|auditoría|módulos contratados/i);
  });

  it("no manda a usar el citófono: no todos los condominios lo tienen (sección `intercom`)", () => {
    expect(JSON.stringify([guideSections, guideFaqs])).not.toMatch(/cit[oó]fono/i);
  });

  it("no nombra al condominio: sirve en cualquier comunidad", () => {
    const text = JSON.stringify([guideSections, guideFaqs]);
    expect(text).not.toContain(site.name);
    expect(text).not.toContain(site.shortName);
  });

  it("las secciones completas de los vecinos viven en su propia página", () => {
    const full = guideSections.find(({ level, audience }) => audience === "residents" && level === "full");
    expect(full && guideSectionHref(full)).toBe(`${GUIDE_FULL_PATH}#${full?.id}`);
  });
});

describe("stepLetter", () => {
  it("nombra los pasos con letras y, pasada la Z, con su número", () => {
    expect([0, 1, 25, 26].map(stepLetter)).toEqual(["A", "B", "Z", "27"]);
  });
});
