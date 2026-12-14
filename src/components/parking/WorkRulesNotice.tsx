import { Alert } from "@/components/ui/Alert";
import type { WorkRules } from "@/types/site";

type Props = {
  rules: WorkRules;
  /** Correo de la administración; sin él, el aviso solo dice a quién escribir. */
  email?: string | null;
  /** Asunto del correo, ej: "Obra en Casa 12". */
  subject: string;
  /** El permiso ya está registrado: quedan solo las normas que debe cumplir mientras dura la obra. */
  registered?: boolean;
};

/** Lo que el reglamento pide antes de una obra: a quién enviar los datos técnicos y las normas que debe cumplir. */
export function WorkRulesNotice({ rules, email, subject, registered = false }: Props) {
  return (
    <Alert severity={registered ? "info" : "warning"}>
      <p className="font-semibold">{registered ? "Durante la obra" : rules.title}</p>
      {!registered && <p className="mt-0.5">{rules.message}</p>}
      {!registered && email && (
        <p className="mt-1">
          Correo:{" "}
          <a
            href={`mailto:${email}?subject=${encodeURIComponent(subject)}`}
            className="inline-flex min-h-11 items-center font-semibold wrap-anywhere text-primary underline sm:min-h-0"
          >
            {/* * En el celular, un correo largo baja de línea en la @ y no a mitad del dominio. */}
            <span>
              {email.split("@")[0]}
              <wbr />@{email.split("@")[1]}
            </span>
          </a>
        </p>
      )}
      <ul className="mt-2 list-disc space-y-1 pl-4">
        {rules.points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </Alert>
  );
}
