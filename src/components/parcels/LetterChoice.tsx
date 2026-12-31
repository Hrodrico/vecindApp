type Props = {
  legend: string;
  name: string;
  letter: boolean;
  onChange: (letter: boolean) => void;
};

/** Encomienda o carta certificada: la carta tiene plazos, así que siempre es importante. */
export function LetterChoice({ legend, name, letter, onChange }: Props) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {[
          { value: "", label: "Encomienda" },
          { value: "on", label: "Carta certificada" },
        ].map((option) => (
          <label
            key={option.value}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-control bg-background px-4 py-2 transition-colors has-checked:border-primary has-checked:bg-primary/8 has-focus-visible:outline-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={letter === (option.value === "on")}
              onChange={() => onChange(option.value === "on")}
              className="h-5 w-5 shrink-0 accent-primary"
            />
            <span className="font-semibold">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
