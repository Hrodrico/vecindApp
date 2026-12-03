import { SignInText } from "./SignInText";
import type { SignInItem } from "./types";

export type SignInListItem = {
  id: string;
  name: string;
  /** Ej: "Comité · Casa 33". */
  detail: string;
  signIn: SignInItem;
};

type Props = { label: string; items: SignInListItem[] };

/** Personas con su último ingreso, solo para ver (ej: el comité, que se edita en Vecinos). */
export function SignInList({ label, items }: Props) {
  return (
    <ul aria-label={label} className="divide-y divide-border rounded-2xl border border-border">
      {items.map((item) => (
        <li key={item.id} className="space-y-1 p-3">
          <p className="font-semibold">{item.name}</p>
          <p className="text-sm text-muted">{item.detail}</p>
          <SignInText signIn={item.signIn} />
        </li>
      ))}
    </ul>
  );
}
