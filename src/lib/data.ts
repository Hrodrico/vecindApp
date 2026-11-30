import { activeSite } from "@/sites";
import { withPlaceholders } from "@/lib/images";
import type {
  AboutContent,
  HeroContent,
  Project,
  Review,
  Service,
} from "@/types/content";

/**
 * Capa de acceso a datos. Los componentes y páginas solo leen contenido a
 * través de estas funciones. Para conectar una base de datos o un CMS,
 * reescribe el cuerpo de cada función manteniendo su firma.
 */

const content = withPlaceholders(activeSite.content);

export async function getHero(): Promise<HeroContent> {
  "use cache";
  return content.hero;
}

export async function getAbout(): Promise<AboutContent> {
  "use cache";
  return content.about;
}

export async function getServices(): Promise<Service[]> {
  "use cache";
  return content.services;
}

export async function getProjects(options?: { featured?: boolean }): Promise<Project[]> {
  "use cache";
  const projects = content.projects.toSorted((a, b) =>
    (b.date ?? "").localeCompare(a.date ?? ""),
  );
  return options?.featured ? projects.filter((p) => p.featured) : projects;
}

export async function getProject(slug: string): Promise<Project | undefined> {
  "use cache";
  return content.projects.find((p) => p.slug === slug);
}

/** `latest`: solo las N más recientes, de la más nueva a la más antigua (sin fecha al final). */
export async function getReviews(options?: { projectSlug?: string; latest?: number }): Promise<Review[]> {
  "use cache";
  const reviews = options?.projectSlug
    ? content.reviews.filter((r) => r.projectSlug === options.projectSlug)
    : content.reviews;
  if (options?.latest === undefined) return reviews;
  return reviews
    .toSorted((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .slice(0, options.latest);
}
