import { stepLetter } from "@/lib/guide";

type Section = {
  id: string;
  title: string;
  intro?: string;
  steps: { text: string }[];
  /** Qué hace cada botón o parte de la pantalla. */
  options?: { name: string; text: string }[];
  tip?: string;
};

type Props = {
  sections: Section[];
  faqs: { id: string; topic: string; question: string; answer: string }[];
};

const FAQ_ID = "preguntas-frecuentes";

/** Un número en un círculo del color principal. ! Es un fondo: sin `print-color-adjust` no se imprime. */
const circle =
  "flex shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground [print-color-adjust:exact]";

/**
 * * La guía en una hoja, para imprimir y dejar a mano: el contenido, las tareas numeradas con sus pasos en letras (igual que en el PDF) y las
 * * preguntas por tema con su respuesta a la vista. Sin capturas ni botones. Impresa va más compacta y las tareas
 * * siguen una tras otra: solo se evita partir los pasos, las opciones o una nota entre dos hojas.
 */
export function GuideSheet({ sections, faqs }: Props) {
  const topics = [...Map.groupBy(faqs, (faq) => faq.topic)];
  const contents = [
    ...sections.map(({ id, title }) => ({ id, title })),
    ...(faqs.length > 0 ? [{ id: FAQ_ID, title: "Preguntas frecuentes" }] : []),
  ];
  return (
    <div className="space-y-10 print:space-y-4 print:text-[10pt] print:leading-snug">
      <nav aria-label="Contenido de la guía" className="rounded-2xl border border-border p-5 print:p-3">
        <ol className="grid gap-x-8 sm:grid-cols-2 print:grid-cols-2">
          {contents.map(({ id, title }, index) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="flex min-h-11 items-center gap-3 font-semibold underline-offset-4 hover:underline print:min-h-0 print:py-0.5"
              >
                <span className="w-6 shrink-0 text-right font-bold text-primary tabular-nums">{index + 1}</span>
                {title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {sections.map((section, index) => (
        <Task key={section.id} number={index + 1} {...section} />
      ))}

      {faqs.length > 0 && (
        <section id={FAQ_ID} aria-labelledby={`${FAQ_ID}-titulo`} className="scroll-mt-24 space-y-5 print:space-y-3">
          <TaskTitle id={`${FAQ_ID}-titulo`} number={contents.length} title="Preguntas frecuentes" />
          {/* * Impresas, en dos columnas corridas: las respuestas cortas no dejan espacios en blanco. */}
          <div className="space-y-5 print:columns-2 print:gap-8 print:space-y-0">
            {topics.map(([topic, items]) => (
              <div key={topic} className="space-y-3 print:space-y-1.5 print:pb-3">
                <h3 className="rounded-lg bg-primary/12 px-4 py-1.5 font-bold text-primary print:break-after-avoid print:rounded-none print:border-b print:border-primary print:bg-transparent print:px-0 print:py-0.5">
                  {topic}
                </h3>
                <dl className="grid gap-x-8 gap-y-4 px-4 sm:grid-cols-2 print:block print:space-y-1.5 print:px-0">
                  {items.map((faq) => (
                    <div key={faq.id} className="print:break-inside-avoid">
                      <dt className="font-semibold">{faq.question}</dt>
                      <dd className="text-muted">{faq.answer}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function TaskTitle({ id, number, title }: { id: string; number: number; title: string }) {
  return (
    <h2
      id={id}
      className="flex items-center gap-3 text-2xl font-bold tracking-tight text-primary print:break-after-avoid print:text-[15pt]"
    >
      <span aria-hidden className={`${circle} h-10 w-10 text-lg print:h-8 print:w-8 print:text-[12pt]`}>
        {number}
      </span>
      {title}
    </h2>
  );
}

function Task({ id, number, title, intro, steps, options = [], tip }: Section & { number: number }) {
  const headingId = `${id}-titulo`;
  return (
    <section id={id} aria-labelledby={headingId} className="scroll-mt-24 space-y-4 print:space-y-2.5">
      {/* * El título, la bajada y los pasos van juntos: un título nunca queda solo al pie de la hoja. */}
      <div className="space-y-4 print:break-inside-avoid print:space-y-2">
        <TaskTitle id={headingId} number={number} title={title} />
        {intro && <p className="text-muted">{intro}</p>}
        <ol className="space-y-3 print:space-y-1.5">
          {steps.map((step, index) => (
            <li key={index} className="flex gap-3">
              <span
                aria-hidden
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-sm font-bold text-primary [print-color-adjust:exact] print:h-[1.45em] print:w-[1.45em] print:text-[9pt]"
              >
                {stepLetter(index)}
              </span>
              <p className="pt-0.5 print:pt-0">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
      {options.length > 0 && (
        <div className="space-y-2 print:space-y-1">
          <h3 className="font-bold text-primary print:break-after-avoid">Qué significa cada opción</h3>
          <dl className="divide-y divide-border border-y border-border print:break-inside-avoid">
            {options.map((option) => (
              <div
                key={option.name}
                className="py-2 sm:grid sm:grid-cols-[12rem_1fr] sm:gap-4 print:grid print:grid-cols-[11rem_1fr] print:gap-4 print:py-1"
              >
                <dt className="font-semibold">{option.name}</dt>
                <dd className="text-muted">{option.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {tip && (
        <div className="flex gap-3 rounded-xl border border-primary/30 bg-primary/12 p-4 print:break-inside-avoid print:border-primary print:p-2">
          <span aria-hidden className={`${circle} h-6 w-6 text-sm print:h-5 print:w-5`}>
            i
          </span>
          <div className="min-w-0">
            <p className="font-bold text-primary">Ten en cuenta</p>
            <p>{tip}</p>
          </div>
        </div>
      )}
    </section>
  );
}
