import { optionCard } from "./option-card";

type Props = {
  /** Prefijo del id de la descripción, único en la página. */
  idPrefix: string;
  option: { value: string; label: string; hint: string };
  checked: boolean;
  onSelect: () => void;
};

/** Con la descripción en varias líneas, el círculo va arriba, junto al nombre. */
const kindCard = optionCard.replace("items-center", "items-start");

/** Un tipo de visita con lo que significa, para elegirlo entre varios. */
export function KindOption({ idPrefix, option, checked, onSelect }: Props) {
  return (
    <label className={kindCard}>
      <input
        type="radio"
        name="kind"
        value={option.value}
        checked={checked}
        onChange={onSelect}
        aria-label={option.label}
        aria-describedby={`${idPrefix}-${option.value}`}
        className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
      />
      <span aria-hidden className="min-w-0">
        <span className="block font-semibold">{option.label}</span>
        <span id={`${idPrefix}-${option.value}`} className="block text-sm text-muted">
          {option.hint}
        </span>
      </span>
    </label>
  );
}
