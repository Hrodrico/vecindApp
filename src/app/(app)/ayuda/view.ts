import { getBoothTerm, getEnabledFeatures, getEnabledModules } from "@/lib/data";
import { visibleModules } from "@/lib/features";
import {
  guideAudienceLabels,
  guideAudienceParam,
  guideAudiences,
  guideDevice,
  guideImageSrc,
  guideFaqsFor,
  guideSectionsFor,
  GUIDE_PATH,
  GUIDE_PDF_PATH,
  parseGuideAudience,
  type GuideAudience,
  type GuideLevel,
} from "@/lib/guide";
import { boothText } from "@/lib/booth-terms";
import { getSession } from "@/lib/session";
import { site } from "@/lib/site";

/** El perfil con cuyos módulos se filtra cada guía. */
const audienceRoles = { residents: "resident", booth: "concierge", admin: "admin" } as const;

/**
 * * Lo que muestran las páginas de /ayuda: las guías del perfil, la elegida y su contenido con lo encendido en el
 * * condominio. Cada guía filtra con los módulos que ve su público (la de la caseta, con los de la caseta), así la
 * * administración ve lo mismo que verá el conserje al que capacita. Sin `level`, la guía entera.
 */
export async function loadGuide(param: string | string[] | undefined, level?: GuideLevel) {
  const [{ resident }, modules, features, term] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
    getBoothTerm(),
  ]);
  const audience = parseGuideAudience(param, resident.role);
  const toggles = {
    modules: visibleModules({ role: audienceRoles[audience] }, { modules, features }),
    features,
  };
  const names = { term, labels: site.labels };
  return {
    audience,
    tabs: guideAudiences(resident.role).map((value) => ({
      value,
      label: boothText(guideAudienceLabels[value], term),
      href: guideHref(value),
    })),
    sections: guideSectionsFor(audience, level, toggles, names).map(({ image, ...section }) => ({
      ...section,
      image: image && {
        ...image,
        src: guideImageSrc(section.id),
        device: guideDevice(audience),
      },
    })),
    faqs: guideFaqsFor(audience, toggles, names),
    hasFull: audience === "residents" && guideSectionsFor("residents", "full", toggles, names).length > 0,
  };
}

/** La guía de un público en /ayuda (ej: `?guia=vecinos`). */
export const guideHref = (audience: GuideAudience) => `${GUIDE_PATH}?guia=${guideAudienceParam[audience]}`;

/** El PDF de la guía entera de un público, para descargar. */
export const guidePdfHref = (audience: GuideAudience) => `${GUIDE_PDF_PATH}?guia=${guideAudienceParam[audience]}`;

/** El título y la bajada de cada guía en papel: la portada del PDF y el encabezado de la hoja para imprimir. */
export const guideDocumentTexts: Record<GuideAudience, { title: string; subtitle: string }> = {
  residents: {
    title: "Guía completa para vecinos",
    subtitle: "Aprende paso a paso cómo usar la app de tu condominio",
  },
  booth: { title: "Guía de la caseta", subtitle: "Lo que haces en cada turno, explicado paso a paso" },
  admin: {
    title: "Guía de la administración",
    subtitle: "Cómo manejar la app del condominio, paso a paso",
  },
};
