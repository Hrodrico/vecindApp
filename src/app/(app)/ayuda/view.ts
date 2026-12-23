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
  parseGuideAudience,
  type GuideAudience,
  type GuideLevel,
} from "@/lib/guide";
import { boothText } from "@/lib/booth-terms";
import { getSession } from "@/lib/session";
import { site } from "@/lib/site";

/**
 * * Lo que muestran las páginas de /ayuda: las guías del perfil, la elegida y su contenido con lo encendido en el
 * * condominio. Cada guía filtra con los módulos que ve su público (la de la caseta, con los de la caseta), así la
 * * administración ve lo mismo que verá el conserje al que capacita.
 */
export async function loadGuide(param: string | string[] | undefined, level: GuideLevel) {
  const [{ resident }, modules, features, term] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
    getBoothTerm(),
  ]);
  const audience = parseGuideAudience(param, resident.role);
  const toggles = {
    modules: visibleModules({ role: audience === "booth" ? "concierge" : "resident" }, { modules, features }),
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

/** La guía de un público en /ayuda (`?guia=vecinos` o `?guia=conserjeria`). */
export const guideHref = (audience: GuideAudience) => `${GUIDE_PATH}?guia=${guideAudienceParam[audience]}`;
