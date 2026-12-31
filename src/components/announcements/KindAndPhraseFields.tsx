import { announcementKindLabels, announcementKinds } from "@/lib/announcements";
import type { AnnouncementKind } from "@/types/content";
import { buttonClass } from "@/components/ui/button-styles";
import { KindIcon } from "./KindIcon";

/** Frase lista: un toque llena el título y el detalle, y después se ajusta. */
export type AnnouncementPhrase = { label: string; title: string; body: string };

/** Qué se avisa: un tipo, con su ícono. */
export function KindField({ kind, onChoose }: { kind: AnnouncementKind; onChoose: (kind: AnnouncementKind) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold">¿Qué quieres avisar?</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2 sm:grid-cols-2">
        {announcementKinds.map((option) => (
          <label
            key={option}
            className="flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl border border-control p-3 text-sm leading-tight font-semibold transition-colors hover:border-accent hover:bg-accent/15 has-checked:border-primary has-checked:bg-primary/12 has-focus-visible:outline-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name="kind"
              value={option}
              checked={kind === option}
              onChange={() => onChoose(option)}
              className="sr-only"
            />
            <KindIcon kind={option} className="h-5 w-5 shrink-0 text-primary" />
            {announcementKindLabels[option]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type PhraseButtonsProps = {
  phrases: AnnouncementPhrase[];
  onApply: (phrase: AnnouncementPhrase) => void;
  disabled: boolean;
};

/** Las frases listas del tipo elegido; sin ninguna, no ocupa lugar. */
export function PhraseButtons({ phrases, onApply, disabled }: PhraseButtonsProps) {
  if (phrases.length === 0) return null;
  return (
    <div role="group" aria-label="Frases listas" className="space-y-1.5">
      <p className="text-sm text-muted">Toca una frase lista y ajústala, o escribe la tuya.</p>
      <div className="flex flex-wrap gap-2">
        {phrases.map((phrase) => (
          <button
            key={phrase.label}
            type="button"
            onClick={() => onApply(phrase)}
            disabled={disabled}
            className={buttonClass("secondary", "sm")}
          >
            {phrase.label}
          </button>
        ))}
      </div>
    </div>
  );
}
