import Link from "next/link";
import { Alert } from "@/components/ui/Alert";
import { Media } from "@/components/ui/Media";
import { buttonClass } from "@/components/ui/button-styles";
import { ArrowLeftIcon } from "@/components/ui/icons";

type Props = {
  id: string;
  title: string;
  intro?: string;
  steps: { text: string }[];
  /** Qué hace cada botón o parte de la pantalla. */
  options?: { name: string; text: string }[];
  tip?: string;
  /** La pantalla donde se hace; sin ella, no hay botón (ej: instalar la app). */
  href?: string;
  /** Texto del botón, ej: "Ir a Estacionamientos". */
  hrefLabel?: string;
  /** Captura de la pantalla, ya comprimida en WebP: se sirve tal cual, sin el optimizador de imágenes. */
  image?: { src: string; alt: string; device: "mobile" | "desktop" };
};

/**
 * Una tarea de la guía de uso: título, para qué sirve, los pasos numerados, qué hace cada opción y, si la hay, una nota y el botón para ir a
 * la pantalla. Lleva su id como ancla, para llegar desde una pregunta frecuente.
 */
export function GuideSectionCard({ id, title, intro, steps, options, tip, href, hrefLabel, image }: Props) {
  const headingId = `${id}-titulo`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="scroll-mt-24 space-y-4 rounded-2xl border border-border p-5 print:break-inside-avoid print:rounded-none print:border-0 print:border-b print:p-0 print:pb-4"
    >
      <div className="space-y-1">
        <h2 id={headingId} className="text-lg font-semibold">
          {title}
        </h2>
        {intro && <p className="text-muted">{intro}</p>}
      </div>
      <ol className="space-y-3">
        {steps.map((step, index) => (
          <li key={index} className="flex gap-3">
            <span
              aria-hidden
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/12 text-sm font-semibold text-primary"
            >
              {index + 1}
            </span>
            <p className="pt-0.5">{step.text}</p>
          </li>
        ))}
      </ol>
      {options && options.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">Qué significa cada opción</h3>
          <dl className="divide-y divide-border">
            {options.map((option) => (
              <div key={option.name} className="py-2">
                <dt className="font-semibold">{option.name}</dt>
                <dd className="text-muted">{option.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {tip && <Alert severity="info">{tip}</Alert>}
      {image && (
        // * La del celular, angosta como un teléfono; la del computador, a lo ancho. Al imprimir, solo los pasos.
        <Media
          image={{ src: image.src, alt: image.alt, unoptimized: true }}
          fallback={null}
          sizes={image.device === "mobile" ? "16rem" : "(min-width: 48rem) 42rem, 100vw"}
          className={`rounded-xl border border-border print:hidden ${
            image.device === "mobile" ? "mx-auto aspect-[824/1280] w-64 max-w-full" : "aspect-[1280/800] w-full"
          }`}
        />
      )}
      {href && hrefLabel && (
        <Link href={href} className={`${buttonClass("secondary", "sm")} print:hidden`}>
          {hrefLabel}
          <ArrowLeftIcon aria-hidden className="h-4 w-4 rotate-180" />
        </Link>
      )}
    </section>
  );
}
